import unittest

from ury.ury.public_menu.importers.csv_items import (
	CsvFormatError,
	group_rows,
	parse_menu_csv,
	parse_price,
	render_csv,
	validate_rows,
)
from ury.ury.public_menu.importers.kami_csv import build_kami_thumbnail_url, is_kami_csv

STANDARD = (
	"name,variant,description,price,category,currency,external_id\n"
	"Latte,Small,Milk coffee,1500,Coffee,KZT,LATTE\n"
	"Latte,Large,,1900.50,,KZT,LATTE\n"
	"Soup,,,2 000,Starters,,\n"
)


class TestParseMenuCsv(unittest.TestCase):
	def test_standard_rows_are_normalized_and_numbered(self):
		rows, source = parse_menu_csv(STANDARD)

		self.assertEqual(source, "standard")
		self.assertEqual([row["row"] for row in rows], [1, 2, 3])
		self.assertEqual(rows[0]["fields"]["external_id"], "LATTE")
		self.assertIsNone(rows[2]["fields"]["currency"])

	def test_russian_and_spanish_headers_with_semicolons_and_bom(self):
		content = "\ufeffНазвание;Цена;Категория\nЛатте;1500;Кофе\n"  # noqa: RUF001
		rows, _source = parse_menu_csv(content.encode("utf-8"))

		self.assertEqual(rows[0]["fields"]["name"], "Латте")
		self.assertEqual(rows[0]["fields"]["price"], "1500")
		self.assertEqual(rows[0]["fields"]["category"], "Кофе")

		rows, _source = parse_menu_csv("nombre,precio\nTaco,10\n")
		self.assertEqual(rows[0]["fields"]["name"], "Taco")

	def test_missing_required_columns_is_a_file_error(self):
		with self.assertRaises(CsvFormatError) as raised:
			parse_menu_csv("name,description\nLatte,Milk\n")
		self.assertEqual(raised.exception.code, "missing_columns")

	def test_empty_and_header_only_files_are_rejected(self):
		for content in ("", "name,price\n", "name,price\n,,\n"):
			with self.assertRaises(CsvFormatError) as raised:
				parse_menu_csv(content)
			self.assertEqual(raised.exception.code, "empty_file")

	def test_row_limit_is_enforced(self):
		content = "name,price\n" + "A,1\n" * 1001
		with self.assertRaises(CsvFormatError) as raised:
			parse_menu_csv(content)
		self.assertEqual(raised.exception.code, "too_many_rows")

	def test_invalid_utf8_is_rejected(self):
		with self.assertRaises(CsvFormatError) as raised:
			parse_menu_csv(b"name,price\n\xff\xfe,1\n")
		self.assertEqual(raised.exception.code, "invalid_encoding")


class TestValidation(unittest.TestCase):
	def _errors(self, **fields):
		base = {"name": "Latte", "price": "10"}
		rows = [{"row": 1, "fields": {**base, **fields}}]
		_valid, errors = validate_rows(rows, allowed_currency="KZT")
		return errors[0]["errors"] if errors else []

	def test_valid_row_has_no_errors(self):
		self.assertEqual(self._errors(currency="kzt", image="https://cdn.test/a.jpg"), [])

	def test_required_and_invalid_values(self):
		self.assertEqual(self._errors(name=None), ["name_required"])
		self.assertEqual(self._errors(price=None), ["price_required"])
		self.assertEqual(self._errors(price="abc"), ["price_invalid"])
		self.assertEqual(self._errors(price="-1"), ["price_invalid"])
		self.assertEqual(self._errors(price="1e999999"), ["price_invalid"])
		self.assertEqual(self._errors(currency="TENGE"), ["currency_invalid"])
		self.assertEqual(self._errors(currency="USD"), ["currency_mismatch"])
		self.assertEqual(self._errors(image="http://cdn.test/a.jpg"), ["image_invalid"])
		self.assertEqual(self._errors(image="javascript:alert(1)"), ["image_invalid"])
		self.assertEqual(self._errors(name="x" * 141), ["name_invalid"])

	def test_price_formats(self):
		self.assertEqual(parse_price("1 250,50"), 1250.5)
		self.assertEqual(parse_price("1,250.50"), 1250.5)
		self.assertEqual(parse_price("0"), 0.0)
		self.assertIsNone(parse_price("NaN"))
		self.assertIsNone(parse_price(""))


class TestGrouping(unittest.TestCase):
	def test_rows_with_the_same_external_id_become_variants(self):
		rows, _source = parse_menu_csv(STANDARD)
		items = group_rows(validate_rows(rows)[0])

		self.assertEqual([item["name"] for item in items], ["Latte", "Soup"])
		latte = items[0]
		self.assertEqual([variant["name"] for variant in latte["variants"]], ["Small", "Large"])
		self.assertEqual([variant["price"] for variant in latte["variants"]], [1500.0, 1900.5])
		self.assertEqual(latte["category"], "Coffee")
		self.assertEqual(latte["description"], "Milk coffee")
		self.assertEqual(items[1]["variants"][0]["price"], 2000.0)

	def test_duplicate_and_missing_variant_names_are_made_unique(self):
		rows, _source = parse_menu_csv("name,variant,price\nTea,,1\nTea,,2\nTea,Regular,3\n")
		variants = group_rows(rows)[0]["variants"]

		self.assertEqual(
			[variant["name"] for variant in variants], ["Regular", "Variant 2", "Regular 3"]
		)

	def test_names_group_case_insensitively_without_external_id(self):
		rows, _source = parse_menu_csv("name,price\nTea,1\ntea,2\n")
		self.assertEqual(len(group_rows(rows)), 1)


class TestKami(unittest.TestCase):
	KAMI = (
		"section_ru,category_ru,item_id,item_ru,description_ru,price_kzt,image\n"
		"Бар,Кофе,K-1,Латте,Молочный,1500,latte.jpg\n"
	)

	def test_kami_export_is_detected_and_mapped(self):
		rows, source = parse_menu_csv(self.KAMI)
		fields = rows[0]["fields"]

		self.assertEqual(source, "kami")
		self.assertEqual(
			(fields["name"], fields["category"], fields["external_id"], fields["currency"]),
			("Латте", "Кофе", "K-1", "KZT"),
		)
		self.assertTrue(fields["image"].endswith("/latte_thumb.jpg"))

	def test_detection_and_thumbnail_rules(self):
		self.assertTrue(is_kami_csv(["\ufeffItem_ID", "ITEM_RU", "price_kzt"]))
		self.assertFalse(is_kami_csv(["name", "price"]))
		self.assertEqual(build_kami_thumbnail_url("https://a.test/x.jpg"), "https://a.test/x.jpg")
		self.assertEqual(build_kami_thumbnail_url("../x.jpg"), "../x.jpg")
		self.assertIsNone(build_kami_thumbnail_url("  "))


class TestRoundTrip(unittest.TestCase):
	def test_exported_csv_parses_back_to_the_same_rows(self):
		source_rows = [
			{"name": "=SUM(A1)", "price": "10.00", "category": "Cold", "external_id": "X-1"},
			{"name": "Tea", "variant": "Large", "price": "5.50", "description": "Hot, sweet"},
		]
		csv_text = render_csv(source_rows)

		self.assertTrue(csv_text.startswith("\ufeff"))
		self.assertIn("'=SUM(A1)", csv_text)
		rows, _source = parse_menu_csv(csv_text)
		self.assertEqual(rows[0]["fields"]["name"], "=SUM(A1)")
		self.assertEqual(rows[0]["fields"]["external_id"], "X-1")
		self.assertEqual(rows[1]["fields"]["description"], "Hot, sweet")
		self.assertEqual(rows[1]["fields"]["price"], "5.50")


if __name__ == "__main__":
	unittest.main()

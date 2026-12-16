import unittest
from unittest.mock import patch

import frappe

from ury.ury.public_menu.restaurant_profile import build_restaurant_profile

MODULE = "ury.ury.public_menu.restaurant_profile"


class TestBuildRestaurantProfile(unittest.TestCase):
	def test_address_phone_override_and_opening_hours_are_publicly_scoped(self):
		restaurant = frappe._dict(
			name="Restaurant A",
			address="ADDRESS-1",
			branch="BRANCH-1",
			active_menu="MENU-1",
			public_description="Description",
			image="/files/logo.png",
			public_banner="/files/banner.png",
			public_slug="restaurant-a",
			public_phone="+7 700 000 0000",
			public_whatsapp=None,
			public_website=None,
			public_instagram=None,
			public_facebook=None,
			public_tiktok=None,
			public_twitter=None,
			service_dine_in=1,
			service_takeout=0,
			service_delivery=1,
			delivery_fee=2.5,
			private_company="Company",
		)
		db_values = [
			frappe._dict(
				address_line1="Street 1",
				address_line2=None,
				city="Almaty",
				state=None,
				country="Kazakhstan",
				pincode=None,
				phone="+7 701 111 1111",
			),
			"SCHEDULE-1",
			frappe._dict(timezone="Asia/Almaty"),
			"PRICE-LIST-1",
			"KZT",
		]

		with (
			patch(
				f"{MODULE}.frappe.db.get_value",
				side_effect=db_values,
			),
			patch(
				f"{MODULE}.frappe.get_all",
				return_value=[
					frappe._dict(
						parentfield="monday",
						service_name="All day",
						open_time="09:00:00",
						close_time="22:00:00",
					)
				],
			),
		):
			profile = build_restaurant_profile(restaurant)

		self.assertEqual(profile["phone"], "+7 700 000 0000")
		self.assertNotIn("phone", profile["address"])
		self.assertEqual(profile["address"]["city"], "Almaty")
		self.assertEqual(profile["currency"], "KZT")
		self.assertEqual(profile["opening_hours"]["timezone"], "Asia/Almaty")
		self.assertEqual(
			profile["opening_hours"]["days"]["monday"],
			[{"service": "All day", "opens": "09:00:00", "closes": "22:00:00"}],
		)
		self.assertNotIn("branch", profile)
		self.assertNotIn("private_company", profile)

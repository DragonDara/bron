import frappe
from frappe import _, msgprint
from frappe.utils import flt

from ury.ury.api.pos_billing import _as_time
from ury.ury.utils.print_format_scope import (
    RECEIPT_DOCTYPE,
    SHIFT_REPORT_DOCTYPE,
    validate_print_format_doctype,
)

from ury.ury.class_overrides.sales_invoice import is_valid_pos_discount_account
from ury.ury_pos.default_customer import validate_order_type_customers


def validate(doc, method):
    validate_bill_check(doc, method)
    validate_cost_center(doc, method)
    validate_credit_settlement(doc, method)
    validate_service_charge(doc, method)
    validate_print_formats(doc, method)
    validate_order_type_customers(doc, method)
    validate_exclude_production_units_from_kot_print(doc, method)
    validate_cash_discount_account(doc, method)


def validate_service_charge(doc, method=None):
    if not doc.get("custom_enable_service_charge"):
        return
    if doc.get("custom_service_charge_order_types") != "Dine In":
        frappe.throw(_("Service charge is currently supported for Dine In orders only."))
    if not 0 < flt(doc.get("custom_service_charge_percentage")) <= 100:
        frappe.throw(_("Set a service charge percentage between 0 and 100."))
    account = doc.get("custom_service_charge_payable_account")
    details = frappe.db.get_value("Account", account, ["company", "root_type", "is_group"], as_dict=True) if account else None
    if not details or details.company != doc.company or details.root_type != "Liability" or details.is_group:
        frappe.throw(_("Choose a liability ledger in this POS Profile's company for waiter service payable."))

    mode = doc.get("custom_service_charge_mode") or "Automatic"
    if mode not in ("Automatic", "Manual"):
        frappe.throw(_("Service Charge Mode must be Automatic or Manual."))
    doc.custom_service_charge_mode = mode

    # Manual: schedule is unused — clear so Desk/API stay consistent.
    if mode == "Manual":
        doc.custom_service_charge_start_time = None
        doc.custom_service_charge_end_time = None
        return

    start = _as_time(doc.get("custom_service_charge_start_time"))
    end = _as_time(doc.get("custom_service_charge_end_time"))

    # Both empty = all day (legacy).
    if start is None and end is None:
        doc.custom_service_charge_start_time = None
        doc.custom_service_charge_end_time = None
        return

    if start is None or end is None:
        frappe.throw(
            _("Set both Service Charge From and Until, or leave both empty for all day.")
        )

    # Same From/Until is ambiguous (zero-length window).
    if start == end:
        frappe.throw(
            _("Service Charge From and Until must differ, or leave both empty for all day.")
        )

    # Persist normalized HH:MM:SS (overnight From > Until is allowed).
    doc.custom_service_charge_start_time = start.strftime("%H:%M:%S")
    doc.custom_service_charge_end_time = end.strftime("%H:%M:%S")


def validate_print_formats(doc, method=None):
    # The pickers' link filters only guide the UI; the customer receipt and
    # the internal shift report must never use each other's layout.
    validate_print_format_doctype(
        doc.get("print_format"), RECEIPT_DOCTYPE, label=_("Print Format")
    )
    validate_print_format_doctype(
        doc.get("custom_shift_report_print_format"),
        SHIFT_REPORT_DOCTYPE,
        label=_("Shift Report Print Format"),
    )


def validate_credit_settlement(doc, method=None):
    if not doc.get("custom_enable_credit_settlement"):
        return

    if not doc.get("custom_credit_mode_of_payment"):
        frappe.throw(_("Select a Credit Mode Of Payment to enable credit settlement."))

    # A credit bill submits with nothing paid, which ERPNext blocks unless the
    # profile allows partial payment.
    if not doc.get("allow_partial_payment"):
        frappe.throw(
            _("Enable 'Allow Partial Payment' on this POS Profile to settle orders on credit.")
        )

    modes = {row.mode_of_payment for row in (doc.get("payments") or [])}
    if doc.custom_credit_mode_of_payment not in modes:
        frappe.throw(
            _("Add {0} to this profile's Payments table before using it for credit.").format(
                doc.custom_credit_mode_of_payment
            )
        )


def validate_cash_discount_account(doc, method=None):
    """Cash Discount Account must be a usable postable account of the POS Profile's company."""
    account = doc.get("cash_discount_account")
    if not account:
        return

    valid, reason = is_valid_pos_discount_account(account, doc.get("company"))
    if not valid:
        frappe.throw(_("Cash Discount Account {0}: {1}").format(account, reason))


def validate_exclude_production_units_from_kot_print(doc, method=None):
    """Excluded units must be production units of this POS Profile."""
    units = {row.production_unit for row in doc.get("custom_exclude_production_units_from_kot_print") or [] if row.production_unit}
    if not units:
        return

    own_units = set(
        frappe.get_all(
            "URY Production Unit",
            filters={"name": ["in", list(units)], "pos_profile": doc.name},
            pluck="name",
        )
    )
    other_units = sorted(units - own_units)
    if other_units:
        frappe.throw(
            _("Exclude Production Units from KOT Print: {0} not linked to POS Profile {1}.").format(
                ", ".join(other_units), doc.name
            )
        )


def validate_bill_check(doc, method):
    if getattr(doc, "printer_settings", None) and isinstance(doc.printer_settings, (list, tuple)):
        for row in doc.printer_settings:
            if hasattr(row, "bill") and hasattr(row, "printer"):
                if not getattr(row, "bill", None) or not getattr(row, "printer", None):
                    msgprint(
                        _(
                            "Either Bill is not enabled / Printer is not selected in Printer Settings."
                        )
                    )
            
def validate_cost_center(doc, method):
    pass

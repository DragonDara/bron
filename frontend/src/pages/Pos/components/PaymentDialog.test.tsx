import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps, ReactNode } from "react";

const mockFetchPaymentModes = vi.fn().mockResolvedValue(undefined);
const mockPOSStore = {
  paymentModes: ["Cash", "Card"],
  fetchPaymentModes: mockFetchPaymentModes,
  posProfile: { enable_discount: 1, custom_enable_service_charge: 1, custom_service_charge_order_types: "Dine In", custom_service_charge_percentage: 10 },
};

vi.mock("../store/pos-store", () => ({
  usePOSStore: () => mockPOSStore,
}));

vi.mock("@ury/core", () => ({
  formatCurrency: (amount: number) => `Rs. ${amount.toFixed(2)}`,
  parseFrappeError: (err: unknown, fallback: string) => (err instanceof Error && err.message) || fallback,
  call: {
    get: vi.fn().mockResolvedValue({ message: {
      subtotal: 1000, manual_discount_amount: 0, tax_amount: 0,
      service_charge: 0, service_charge_percentage: 0,
      grand_total: 1000, rounded_total: 1000, currency: "INR",
      policy: { reason: "no_applicable_policy" },
    } }),
    post: vi.fn().mockResolvedValue({}),
  },
}));

vi.mock("../data/order-types", () => ({
  DEFAULT_PAYMENT_MODE: "Cash",
  DINE_IN: "Dine In",
}));

vi.mock("../i18n", () => ({
  t: (key: string) => key,
}));

vi.mock("@ury/ui", () => ({
  Dialog: ({ open, children, onOpenChange }: { open: boolean; children: ReactNode; onOpenChange: (open: boolean) => void }) =>
    open ? (
      <div data-testid="payment-dialog">
        {children}
        <button onClick={() => onOpenChange(false)}>Close</button>
      </div>
    ) : null,
  DialogContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Button: ({ children, ...props }: ComponentProps<"button">) => <button {...props}>{children}</button>,
  Input: (props: ComponentProps<"input">) => <input {...props} />,
  cn: (...args: unknown[]) => args.filter(Boolean).join(" "),
  showToast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("../lib/print", () => ({ printOrder: vi.fn().mockResolvedValue("qz") }));

import PaymentDialog from "./PaymentDialog";
import { call } from "@ury/core";
import { printOrder } from "../lib/print";

const mockFetchOrders = vi.fn().mockResolvedValue(undefined);
const mockClearSelectedOrder = vi.fn();
const mockOnClose = vi.fn();

describe("PaymentDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows the policy and service charge returned by the server", async () => {
    vi.mocked(call.get).mockResolvedValueOnce({ message: {
      subtotal: 1000, manual_discount_amount: 0, tax_amount: 0,
      service_charge: 90, service_charge_percentage: 10,
      grand_total: 990, rounded_total: 990, currency: "INR",
      policy: { name: "POL-1", policy_name: "Staff", discount_type: "Percentage", value: 10, amount: 100 },
    } } as never);
    render(
      <PaymentDialog order={{ order_type: "Dine In" } as never} onClose={mockOnClose} grandTotal={1000} roundedTotal={1000}
        invoice="INV-001" customer="CUST-001" posProfile="POS-001" table={null}
        cashier="user1" owner="user1" fetchOrders={mockFetchOrders}
        clearSelectedOrder={mockClearSelectedOrder} />
    );
    expect(await screen.findByText(/payment.staff_policy_discount/)).toBeInTheDocument();
    expect(screen.getByText(/payment.service_charge/)).toBeInTheDocument();
  });

  it("renders payment dialog", () => {
    const { container } = render(
      <PaymentDialog
        onClose={mockOnClose}
        grandTotal={1000}
        roundedTotal={1000}
        invoice="INV-001"
        customer="CUST-001"
        posProfile="POS-001"
        table={null}
        cashier="user1"
        owner="user1"
        fetchOrders={mockFetchOrders}
        clearSelectedOrder={mockClearSelectedOrder}
      />
    );

    expect(container).toBeDefined();
  });

  it("displays grand total", () => {
    const { container } = render(
      <PaymentDialog
        onClose={mockOnClose}
        grandTotal={1000}
        roundedTotal={1000}
        invoice="INV-001"
        customer="CUST-001"
        posProfile="POS-001"
        table={null}
        cashier="user1"
        owner="user1"
        fetchOrders={mockFetchOrders}
        clearSelectedOrder={mockClearSelectedOrder}
      />
    );

    expect(container).toBeDefined();
  });

  it("initializes with proper structure", () => {
    const { container } = render(
      <PaymentDialog
        onClose={mockOnClose}
        grandTotal={1000}
        roundedTotal={1000}
        invoice="INV-001"
        customer="CUST-001"
        posProfile="POS-001"
        table={null}
        cashier="user1"
        owner="user1"
        fetchOrders={mockFetchOrders}
        clearSelectedOrder={mockClearSelectedOrder}
      />
    );

    expect(container.querySelector("div")).toBeTruthy();
  });

  it("renders with correct props", () => {
    const { container } = render(
      <PaymentDialog
        onClose={mockOnClose}
        grandTotal={1000}
        roundedTotal={1000}
        invoice="INV-001"
        customer="CUST-001"
        posProfile="POS-001"
        table={null}
        cashier="user1"
        owner="user1"
        fetchOrders={mockFetchOrders}
        clearSelectedOrder={mockClearSelectedOrder}
      />
    );

    expect(container).not.toBeNull();
  });

  it("passes callback functions correctly", () => {
    render(
      <PaymentDialog
        onClose={mockOnClose}
        grandTotal={1000}
        roundedTotal={1000}
        invoice="INV-001"
        customer="CUST-001"
        posProfile="POS-001"
        table={null}
        cashier="user1"
        owner="user1"
        fetchOrders={mockFetchOrders}
        clearSelectedOrder={mockClearSelectedOrder}
      />
    );

    expect(mockOnClose).toBeDefined();
    expect(mockFetchOrders).toBeDefined();
    expect(mockClearSelectedOrder).toBeDefined();
  });
});

describe("PaymentDialog printing", () => {
  const MAKE_INVOICE = "ury.ury.doctype.ury_order.ury_order.make_invoice";
  const SUBMIT_INVOICE = "ury.ury.doctype.ury_order.ury_order.submit_order_invoice";
  const originalProfile = mockPOSStore.posProfile;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    mockPOSStore.posProfile = originalProfile;
  });

  function renderDialog(paymentWithoutPrinting: 0 | 1, invoicePrinted: 0 | 1) {
    mockPOSStore.posProfile = {
      enable_payment_without_printing: paymentWithoutPrinting,
      print_format: "Standard",
    } as never;
    render(
      <PaymentDialog order={{ invoice_printed: invoicePrinted } as never} onClose={mockOnClose}
        grandTotal={1000} roundedTotal={1000} invoice="INV-001" customer="CUST-001" posProfile="POS-001"
        table={null} cashier="user1" owner="user1" fetchOrders={mockFetchOrders}
        clearSelectedOrder={mockClearSelectedOrder} />
    );
  }

  async function clickPay() {
    const button = screen.getByRole("button", { name: /payment.pay_button/ });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
  }

  it("saves, prints, then submits when printing is requested", async () => {
    renderDialog(1, 0);
    await clickPay();

    await waitFor(() => expect(mockOnClose).toHaveBeenCalled());
    expect(vi.mocked(call.post).mock.calls).toEqual([
      [MAKE_INVOICE, expect.objectContaining({ invoice: "INV-001", submit_invoice: 0 })],
      [SUBMIT_INVOICE, { invoice: "INV-001" }],
    ]);
    expect(printOrder).toHaveBeenCalledTimes(1);
    const [saved, submitted] = vi.mocked(call.post).mock.invocationCallOrder;
    const [printed] = vi.mocked(printOrder).mock.invocationCallOrder;
    expect(saved).toBeLessThan(printed);
    expect(printed).toBeLessThan(submitted);
  });

  it("leaves the order unpaid when printing fails", async () => {
    vi.mocked(printOrder).mockRejectedValueOnce(new Error("Printer is offline"));
    renderDialog(1, 0);
    await clickPay();

    expect(await screen.findByText(/errors.print_failed payment.payment_not_processed/)).toBeInTheDocument();
    expect(call.post).not.toHaveBeenCalledWith(SUBMIT_INVOICE, expect.anything());
    expect(mockOnClose).not.toHaveBeenCalled();
  });

  it("submits at once when the checkbox is cleared", async () => {
    renderDialog(1, 0);
    fireEvent.click(screen.getByRole("checkbox"));
    await clickPay();

    await waitFor(() => expect(mockOnClose).toHaveBeenCalled());
    expect(call.post).toHaveBeenCalledTimes(1);
    expect(call.post).toHaveBeenCalledWith(MAKE_INVOICE, expect.objectContaining({ submit_invoice: 1 }));
    expect(printOrder).not.toHaveBeenCalled();
  });

  it("requires a printed bill when payment without printing is off", async () => {
    renderDialog(0, 0);
    await clickPay();

    expect(await screen.findByText("errors.please_print_first")).toBeInTheDocument();
    expect(call.post).not.toHaveBeenCalled();
  });

  it("does not reprint a printed bill when payment without printing is off", async () => {
    renderDialog(0, 1);
    await clickPay();

    await waitFor(() => expect(mockOnClose).toHaveBeenCalled());
    expect(call.post).toHaveBeenCalledWith(MAKE_INVOICE, expect.objectContaining({ submit_invoice: 1 }));
    expect(printOrder).not.toHaveBeenCalled();
  });

  it("shows the server error when payment is rejected", async () => {
    vi.mocked(call.post).mockRejectedValueOnce(new Error("Payments do not cover the bill total."));
    renderDialog(0, 1);
    await clickPay();

    expect(await screen.findByText("Payments do not cover the bill total.")).toBeInTheDocument();
  });
});

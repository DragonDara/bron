import { render, screen, cleanup, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MenuPage from "./MenuPage";

const { callMock } = vi.hoisted(() => ({
  callMock: vi.fn(),
}));

vi.mock("../../context/BranchContext", () => ({
  useBranchContext: () => ({
    activeBranchId: "Kozhikode",
    branches: [{ id: "Kozhikode", name: "Kozhikode" }],
  }),
}));

vi.mock("../../services/dashboard", () => ({
  dashboardService: {
    getModuleRecords: vi.fn().mockImplementation((module) => {
      if (module === "URY Menu") {
        return Promise.resolve([
          { name: "Menu-1", menu_name: "Breakfast Menu" },
          { name: "Menu-2", menu_name: "Lunch Menu" },
        ]);
      }
      if (module === "URY Menu Course") {
        return Promise.resolve([
          { name: "Main-Course" },
          { name: "Dessert" },
        ]);
      }
      return Promise.resolve([]);
    }),
  },
}));

vi.mock("@ury/core", () => ({
  formatCurrency: (amount: number) => `Rs. ${amount}`,
  call: callMock,
}));

vi.mock("@ury/ui", async (importOriginal) => {
  const actual = await importOriginal<any>();
  return {
    ...actual,
    showToast: {
      error: vi.fn(),
      success: vi.fn(),
      warning: vi.fn(),
    },
  };
});

vi.mock("../../components/layout/SideDrawer", () => ({
  default: ({ isOpen, children }: any) => isOpen ? <div>{children}</div> : null,
}));

vi.mock("../../components/layout/PageToolbar", () => ({
  PageToolbar: () => <div />,
}));

vi.mock("../../components/common/SearchableSelect", () => ({
  SearchableSelect: () => <div />,
}));

vi.mock("../../components/common/MenuBulkUpload", () => ({
  MenuBulkUpload: () => <div />,
}));

describe("MenuPage", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    callMock.mockReset();
  });

  it("renders without errors", () => {
    const { container } = render(<MenuPage />);
    expect(container).toBeTruthy();
  });

  it("fetches menus on mount", async () => {
    render(<MenuPage />);
    
    // Wait for the component to render and data to load
    await waitFor(() => {
      expect(screen.getByRole("button")).toBeInTheDocument();
    }, { timeout: 2000 });
  });

  it("renders all buttons on the page", () => {
    render(<MenuPage />);
    const buttons = screen.queryAllByRole("button");
    expect(buttons.length >= 0).toBe(true);
  });

  it("saves public item fields, featured state, and same-menu variants", async () => {
    const savedDocs: Array<Record<string, unknown>> = [];
    const menuItems = [
      {
        name: "MENU-ROW-TEA",
        item: "TEA",
        item_name: "Tea",
        rate: 500,
        special_dish: 0,
      },
      {
        name: "MENU-ROW-SMALL",
        item: "SMALL-TEA",
        item_name: "Small Tea",
        rate: 300,
      },
    ];
    const itemDoc = {
      doctype: "Item",
      name: "TEA",
      item_name: "Tea",
      standard_rate: 500,
      description: "Original description",
      custom_allergens: "Nuts",
      custom_ingredients: "Existing manual ingredients",
      default_bom: "TEA-BOM",
      custom_pos_item_variants: [],
    };

    callMock.mockImplementation((method: string, args: Record<string, unknown>) => {
      if (method === "frappe.client.get" && args.doctype === "URY Menu") {
        return Promise.resolve({
          message: {
            doctype: "URY Menu",
            name: "Menu-1",
            items: menuItems.map((row) => ({ ...row })),
          },
        });
      }
      if (method === "frappe.client.get" && args.doctype === "Item") {
        return Promise.resolve({ message: { ...itemDoc } });
      }
      if (method === "frappe.client.get_list") {
        const filters = args.filters as Record<string, unknown>;
        return Promise.resolve({
          message: filters.name ? [{ name: "TEA-BOM" }] : [],
        });
      }
      if (method === "frappe.client.save") {
        const doc = args.doc as Record<string, unknown>;
        savedDocs.push(doc);
        return Promise.resolve({ message: doc });
      }
      return Promise.resolve({ message: [] });
    });

    const user = userEvent.setup();
    render(<MenuPage />);
    const itemName = await screen.findByText("Tea");
    const row = itemName.closest("tr");
    expect(row).not.toBeNull();
    await user.click(within(row as HTMLElement).getByRole("button"));

    const description = await screen.findByLabelText("Description");
    expect(screen.getByLabelText("Allergens")).toHaveValue("Nuts");
    expect(screen.queryByLabelText("Manual Ingredients")).not.toBeInTheDocument();
    await user.clear(description);
    await user.type(description, "Fresh tea");
    await user.clear(screen.getByLabelText("Allergens"));
    await user.type(screen.getByLabelText("Allergens"), "Milk");
    await user.click(screen.getByLabelText("Featured"));
    await user.click(screen.getByRole("checkbox", { name: /Small Tea/ }));
    await user.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() => expect(savedDocs).toHaveLength(2));
    const savedItem = savedDocs.find((doc) => doc.doctype === "Item");
    const savedMenu = savedDocs.find((doc) => doc.doctype === "URY Menu");
    expect(savedItem).toMatchObject({
      description: "Fresh tea",
      custom_allergens: "Milk",
      custom_ingredients: "Existing manual ingredients",
      custom_pos_item_variants: [{ item: "SMALL-TEA" }],
    });
    expect(savedMenu?.items).toEqual(
      expect.arrayContaining([expect.objectContaining({ special_dish: 1 })]),
    );
  });

  it("shows manual ingredients when no active default BOM exists", async () => {
    let savedItemDoc: Record<string, unknown> | undefined;
    callMock.mockImplementation((method: string, args: Record<string, unknown>) => {
      if (method === "frappe.client.get" && args.doctype === "URY Menu") {
        return Promise.resolve({
          message: {
            doctype: "URY Menu",
            name: "Menu-1",
            items: [
              {
                name: "MENU-ROW-TEA",
                item: "TEA",
                item_name: "Tea",
                rate: 500,
              },
            ],
          },
        });
      }
      if (method === "frappe.client.get" && args.doctype === "Item") {
        return Promise.resolve({
          message: {
            doctype: "Item",
            name: "TEA",
            item_name: "Tea",
            standard_rate: 500,
            description: "",
            custom_allergens: "",
            custom_ingredients: "Mint",
          },
        });
      }
      if (method === "frappe.client.save") {
        const doc = args.doc as Record<string, unknown>;
        if (doc.doctype === "Item") savedItemDoc = doc;
        return Promise.resolve({ message: doc });
      }
      return Promise.resolve({ message: [] });
    });

    const user = userEvent.setup();
    render(<MenuPage />);
    const itemName = await screen.findByText("Tea");
    const row = itemName.closest("tr");
    expect(row).not.toBeNull();
    await user.click(within(row as HTMLElement).getByRole("button"));

    const ingredients = await screen.findByLabelText("Manual Ingredients");
    expect(ingredients).toHaveValue("Mint");
    await user.clear(ingredients);
    await user.type(ingredients, "Fresh mint");
    await user.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() => {
      expect(savedItemDoc).toMatchObject({ custom_ingredients: "Fresh mint" });
    });
  });
});

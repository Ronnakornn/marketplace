/**
 * @vitest-environment jsdom
 */
import type { ReactNode } from "react";
import * as React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SellerProductCreatePage, SellerProductEditPage, SellerProductsPage } from "./SellerProductPages";
import { useSellerProducts } from "../hooks/useSellerManage";

vi.mock("#/lib/query-session", () => ({ useQuerySessionUserId: () => "seller-1" }));

const refetch = vi.fn();
const push = vi.fn();
const createMutate = vi.fn();
const updateMutate = vi.fn();
const archiveMutate = vi.fn();
const createVariantMutate = vi.fn();
const updateVariantMutate = vi.fn();
const deleteVariantMutate = vi.fn();
const updateVariantStockMutate = vi.fn();
const uploadImageMutate = vi.fn();
const updateImageOrderMutate = vi.fn();
const updateImageMutate = vi.fn();
const deleteImageMutate = vi.fn();
const uploadVideoMutate = vi.fn();
const deleteVideoMutate = vi.fn();
const updateOptionsMutate = vi.fn();
const publishMutate = vi.fn();
const answerQuestionMutate = vi.fn();
let sellerSearchParams = "";
let sellerLocale: "en" | "th" = "en";

const products: Array<any> = [
  {
    id: "prod_1",
    title: "Cotton Shirt",
    titleTh: "เสื้อผ้าฝ้าย",
    titleEn: "Cotton Shirt",
    slug: "cotton-shirt",
    description: "Soft shirt",
    descriptionTh: "",
    descriptionEn: "",
    status: "DRAFT",
    categoryId: "cat_1",
    category: { id: "cat_1", name: "Fashion", slug: "fashion" },
    brandId: "brand_1",
    brand: { id: "brand_1", name: "Acme", slug: "acme", code: "ACME", isActive: true },
    metaTitle: "",
    metaDescription: "",
    warrantyInfo: "",
    condition: "",
    countryOfOrigin: "",
    highlights: [{ text: "Soft cotton", sortOrder: 0 }],
    attributes: [{ attributeKey: "color", displayName: "Color", value: "Blue", isFilterable: true }],
    moderationCase: null,
    options: [
      {
        id: "opt_color",
        name: "Color",
        nameTh: null,
        nameEn: "Color",
        sortOrder: 0,
        values: [
          { id: "opt_value_blue", optionId: "opt_color", value: "Blue", valueTh: null, valueEn: "Blue", displayType: "TEXT", colorHex: "#0000ff", sortOrder: 0 },
        ],
      },
    ],
    images: [
      { id: "img_1", productId: "prod_1", url: "https://example.com/shirt.jpg", altText: "Cotton shirt front", sortOrder: 0, isPrimary: true, width: 800, height: 600 },
    ],
    variants: [
      {
        id: "var_1",
        sku: "SHIRT-1",
        title: "Small",
        titleTh: null,
        titleEn: "Small",
        price: 1299,
        currency: "USD",
        status: "ACTIVE",
        weightGrams: 250,
        lengthMm: 300,
        widthMm: 200,
        heightMm: 20,
        inventory: { quantityOnHand: 10, quantityReserved: 2, reorderLevel: 1 },
        optionValues: [{ optionValueId: "opt_value_blue", optionValue: { id: "opt_value_blue", value: "Blue", option: { id: "opt_color", name: "Color" } } }],
      },
    ],
  },
  {
    id: "prod_2",
    title: "Archived Hat",
    titleTh: null,
    titleEn: null,
    slug: "archived-hat",
    description: null,
    descriptionTh: null,
    descriptionEn: null,
    status: "ARCHIVED",
    categoryId: null,
    category: null,
    brandId: null,
    brand: null,
    metaTitle: null,
    metaDescription: null,
    warrantyInfo: null,
    condition: null,
    countryOfOrigin: null,
    highlights: [],
    attributes: [],
    options: [],
    moderationCase: { actions: [{ action: "REJECT", note: "Missing image proof" }] },
    images: [],
    variants: [],
  },
];

let sellerProductsState: {
  data?: { data: typeof products; meta: { nextCursor: string | null; hasNextPage: boolean; totalCount?: number; page?: number; pageSize?: number } };
  error?: Error | null;
  isLoading?: boolean;
} = {
  data: { data: products, meta: { nextCursor: null, hasNextPage: false } },
  error: null,
  isLoading: false,
};

const categorySpecDefinitions = [
  { id: "spec_color", attributeKey: "color", displayName: "Color", valueType: "TEXT", isRequired: true, isFilterable: true, allowedValues: ["Blue", "Black"], sortOrder: 0 },
  { id: "spec_weight", attributeKey: "weight", displayName: "Weight", valueType: "NUMBER", unit: "kg", isRequired: false, isFilterable: true, allowedValues: null, sortOrder: 1 },
  { id: "spec_fragile", attributeKey: "fragile", displayName: "Fragile", valueType: "BOOLEAN", isRequired: false, isFilterable: true, allowedValues: null, sortOrder: 2 },
  { id: "spec_material", attributeKey: "material", displayName: "Material", valueType: "MULTI_SELECT", isRequired: false, isFilterable: true, allowedValues: null, sortOrder: 3 },
];

let sellerCategories: Array<any> = [
  {
    id: "cat_1",
    name: "Fashion",
    slug: "fashion",
    sortOrder: 0,
    attributeDefinitions: categorySpecDefinitions,
  },
];

let sellerCategorySpecsById: Record<string, Array<any> | undefined> = {
  cat_1: undefined,
};

let sellerQuestionsByProductId: Record<string, Array<any>> = {};
let sellerQuestionPending = false;
let sellerQuestionSuccess = false;
let sellerQuestionError: Error | null = null;

vi.mock("next/link", () => ({
  default: ({ href, children, prefetch: _prefetch, ...props }: { href: string; children: ReactNode; prefetch?: boolean }) => <a href={href} {...props}>{children}</a>,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(sellerSearchParams),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("#/i18n/client", async () => {
  const { default: messages } = await import("../../../../messages/en.json");
  const { default: thaiMessages } = await import("../../../../messages/th.json");
  return {
    useLocale: () => sellerLocale,
    useTranslations: () => (key: string) => {
      if (key === "seller.editor.untitledDraft" && sellerLocale === "th") return thaiMessages.seller.editor.untitledDraft;
      const value = key.split(".").reduce<unknown>((current, part) => {
        if (!current || typeof current !== "object") return undefined;
        return (current as Record<string, unknown>)[part];
      }, messages);
      return typeof value === "string" ? value : key;
    },
  };
});

vi.mock("#/components/ui/alert-dialog", () => ({
  AlertDialog: ({ children, open }: { children: ReactNode; open?: boolean }) => (open ? <>{children}</> : null),
  AlertDialogAction: ({ children, onClick, disabled }: { children: ReactNode; onClick?: () => void; disabled?: boolean }) => <button type="button" disabled={disabled} onClick={onClick}>{children}</button>,
  AlertDialogCancel: ({ children, disabled }: { children: ReactNode; disabled?: boolean }) => <button type="button" disabled={disabled}>{children}</button>,
  AlertDialogContent: ({ children }: { children: ReactNode }) => <div role="alertdialog">{children}</div>,
  AlertDialogDescription: ({ children }: { children: ReactNode }) => <p>{children}</p>,
  AlertDialogFooter: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  AlertDialogHeader: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  AlertDialogTitle: ({ children }: { children: ReactNode }) => <h2>{children}</h2>,
}));

vi.mock("#/components/ui/select", () => {
  const SelectContext = React.createContext<((value: string) => void) | undefined>(undefined);
  return {
    Select: ({ children, value, onValueChange }: { children: ReactNode; value?: string; onValueChange?: (value: string) => void }) => (
      <SelectContext.Provider value={onValueChange}>
        <div data-value={value}>{children}</div>
      </SelectContext.Provider>
    ),
    SelectContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
    SelectItem: ({ children, value }: { children: ReactNode; value: string }) => {
      const onValueChange = React.useContext(SelectContext);
      return <button type="button" data-value={value} onClick={() => onValueChange?.(value)}>{children}</button>;
    },
    SelectTrigger: ({ children, "aria-label": ariaLabel, id }: { children: ReactNode; "aria-label"?: string; id?: string }) => <span id={id} aria-label={ariaLabel}>{children}</span>,
    SelectValue: () => null,
  };
});

vi.mock("#/components/ui/button", () => ({
  Button: ({ children, asChild, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode; asChild?: boolean }) => (
    asChild && React.isValidElement(children) ? React.cloneElement(children, props) : <button {...props}>{children}</button>
  ),
}));

vi.mock("#/components/ui/card", () => ({
  Card: ({ children }: { children: ReactNode }) => <section>{children}</section>,
  CardContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  CardHeader: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  CardTitle: ({ children }: { children: ReactNode }) => <h3>{children}</h3>,
}));

vi.mock("#/components/ui/input", () => ({
  Input: (props: React.InputHTMLAttributes<HTMLInputElement>) => <input {...props} />,
}));

vi.mock("#/components/ui/label", () => ({
  Label: ({ children, ...props }: React.LabelHTMLAttributes<HTMLLabelElement> & { children: ReactNode }) => <label {...props}>{children}</label>,
}));

vi.mock("#/components/ui/textarea", () => ({
  Textarea: (props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...props} />,
}));

vi.mock("../hooks/useSellerManage", () => ({
  useSellerProducts: vi.fn(() => ({
    ...sellerProductsState,
    refetch,
  })),
  useSellerProduct: vi.fn((productId?: string) => ({
    data: productId ? (sellerProductsState.data?.data ?? products).find((product) => product.id === productId) : undefined,
    error: sellerProductsState.error,
    isLoading: sellerProductsState.isLoading,
    refetch,
  })),
  useSellerProductQuestions: vi.fn((productId?: string) => ({
    data: productId ? sellerQuestionsByProductId[productId] ?? [] : [],
    error: null,
    isLoading: false,
    refetch,
  })),
  useSellerCategories: vi.fn(() => ({
    data: sellerCategories,
    isLoading: false,
  })),
  useSellerCategorySpecs: vi.fn((categoryId?: string | null) => ({
    data: categoryId ? sellerCategorySpecsById[categoryId] : undefined,
    isLoading: false,
  })),
  useSellerBrands: vi.fn(() => ({ data: [{ id: "brand_1", name: "Acme", slug: "acme", code: "ACME", isActive: true }], isLoading: false })),
  useCreateSellerProduct: vi.fn(() => ({ mutate: createMutate, mutateAsync: (input: unknown) => new Promise((resolve, reject) => createMutate(input, { onSuccess: resolve, onError: reject })), isPending: false })),
  useUpdateSellerProduct: vi.fn(() => ({ mutate: updateMutate, isPending: false })),
  useArchiveSellerProduct: vi.fn(() => ({ mutate: archiveMutate, isPending: false })),
  useCreateSellerVariant: vi.fn(() => ({ mutate: createVariantMutate, isPending: false })),
  useUpdateSellerVariant: vi.fn(() => ({ mutate: updateVariantMutate, isPending: false })),
  useDeleteSellerVariant: vi.fn(() => ({ mutate: deleteVariantMutate, isPending: false })),
  useUpdateSellerVariantStock: vi.fn(() => ({ mutate: updateVariantStockMutate, isPending: false })),
  useUploadAndCreateSellerProductImage: vi.fn(() => ({ mutate: uploadImageMutate, isPending: false })),
  useUpdateSellerProductImagesOrder: vi.fn(() => ({ mutate: updateImageOrderMutate, isPending: false })),
  useUpdateSellerProductImage: vi.fn(() => ({ mutate: updateImageMutate, isPending: false })),
  useDeleteSellerProductImage: vi.fn(() => ({ mutate: deleteImageMutate, isPending: false })),
  useUploadAndUpsertSellerProductVideo: vi.fn(() => ({ mutate: uploadVideoMutate, isPending: false })),
  useDeleteSellerProductVideo: vi.fn(() => ({ mutate: deleteVideoMutate, isPending: false })),
  useUpdateSellerProductOptions: vi.fn(() => ({ mutate: updateOptionsMutate, isPending: false })),
  usePublishSellerProduct: vi.fn(() => ({ mutate: publishMutate, isPending: false })),
  useAnswerSellerProductQuestion: vi.fn(() => ({
    mutate: answerQuestionMutate,
    isPending: sellerQuestionPending,
    isSuccess: sellerQuestionSuccess,
    error: sellerQuestionError,
  })),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  sellerProductsState = { data: { data: products, meta: { nextCursor: null, hasNextPage: false } }, error: null, isLoading: false };
  sellerCategories = [{ id: "cat_1", name: "Fashion", slug: "fashion", sortOrder: 0, attributeDefinitions: categorySpecDefinitions }];
  sellerCategorySpecsById = { cat_1: undefined };
  sellerQuestionsByProductId = {};
  sellerQuestionPending = false;
  sellerQuestionSuccess = false;
  sellerQuestionError = null;
  sellerSearchParams = "";
  sellerLocale = "en";
});

describe("Seller product pages", () => {
  it("renders product list controls and links to create and edit pages", () => {
    render(<SellerProductsPage />);

    expect(screen.getAllByText("Cotton Shirt").length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Search products")).toBeTruthy();
    expect(screen.getByLabelText("Filter by product status")).toBeTruthy();
    expect(screen.getByRole("link", { name: /create product/i }).getAttribute("href")).toBe("/en/seller/products/new");
    expect(screen.getByRole("link", { name: "Edit Cotton Shirt" }).getAttribute("href")).toBe("/en/seller/products/prod_1");
  });

  it("renders the full server page and uses one footer for server navigation", () => {
    sellerProductsState.data = {
      data: Array.from({ length: 20 }, (_, index) => ({ ...products[0], id: `product-${index}`, title: `Product ${index}`, titleEn: `Product ${index}` })),
      meta: { nextCursor: "legacy-cursor", hasNextPage: true, totalCount: 45, page: 1, pageSize: 20 },
    };
    render(<SellerProductsPage />);

    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(21);
    expect(screen.getAllByRole("button", { name: "Next page" })).toHaveLength(1);
    expect(screen.getByText(/Showing 1-20 of 45/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Sort by/ })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(useSellerProducts).toHaveBeenLastCalledWith({ q: "", status: "", shopId: undefined, page: 2, limit: 20 });
    fireEvent.click(screen.getByRole("button", { name: "Previous page" }));
    expect(useSellerProducts).toHaveBeenLastCalledWith({ q: "", status: "", shopId: undefined, page: 1, limit: 20 });
  });

  it("resets server pagination when search, status or page size changes", () => {
    sellerProductsState.data = { data: products, meta: { nextCursor: null, hasNextPage: true, totalCount: 60 } };
    render(<SellerProductsPage />);

    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    fireEvent.change(screen.getByLabelText("Search products"), { target: { value: "shirt" } });
    expect(useSellerProducts).toHaveBeenLastCalledWith({ q: "shirt", status: "", shopId: undefined, page: 1, limit: 20 });
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    fireEvent.click(screen.getByRole("button", { name: "Active" }));
    expect(useSellerProducts).toHaveBeenLastCalledWith({ q: "shirt", status: "ACTIVE", shopId: undefined, page: 1, limit: 20 });
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    fireEvent.change(screen.getByLabelText("Rows per page"), { target: { value: "50" } });
    expect(useSellerProducts).toHaveBeenLastCalledWith({ q: "shirt", status: "ACTIVE", shopId: undefined, page: 1, limit: 50 });
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(useSellerProducts).toHaveBeenLastCalledWith({ q: "", status: "", shopId: undefined, page: 1, limit: 50 });
  });

  it("resets pagination and keeps product actions scoped when the selected shop changes", () => {
    sellerSearchParams = "shopId=shop-1";
    sellerProductsState.data = { data: products, meta: { nextCursor: null, hasNextPage: true, totalCount: 45 } };
    const view = render(<SellerProductsPage />);
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(useSellerProducts).toHaveBeenLastCalledWith({ q: "", status: "", shopId: "shop-1", page: 2, limit: 20 });

    sellerSearchParams = "shopId=shop-2";
    view.rerender(<SellerProductsPage />);
    expect(useSellerProducts).toHaveBeenLastCalledWith({ q: "", status: "", shopId: "shop-2", page: 1, limit: 20 });
    expect(screen.getByRole("link", { name: "Edit Cotton Shirt" }).getAttribute("href")).toBe("/en/seller/products/prod_1?shopId=shop-2");
  });

  it("renders localized product titles and an accessible image fallback", () => {
    sellerLocale = "th";
    render(<SellerProductsPage />);
    expect(screen.getByText("เสื้อผ้าฝ้าย")).toBeTruthy();
    expect(screen.getByRole("img", { name: "เสื้อผ้าฝ้าย" }).getAttribute("src")).toBe("https://example.com/shirt.jpg");
    expect(screen.getByRole("img", { name: "No image for Archived Hat" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Edit เสื้อผ้าฝ้าย" })).toBeTruthy();
  });

  it("displays large prices exactly and keeps different currencies separate", () => {
    sellerProductsState.data = {
      data: [{ ...products[0], variants: [
        { ...products[0].variants[0], price: "9007199254740993", currency: "USD" },
        { ...products[0].variants[0], id: "thb-variant", price: "1299", currency: "THB" },
      ] }],
      meta: { nextCursor: null, hasNextPage: false, totalCount: 1 },
    };
    render(<SellerProductsPage />);
    expect(screen.getByText(/\$90,071,992,547,409\.93/)).toBeTruthy();
    expect(screen.getByText(/THB\s*12\.99/)).toBeTruthy();
  });

  it("returns to a valid page when an archive removes the final row", async () => {
    sellerProductsState.data = { data: products, meta: { nextCursor: null, hasNextPage: true, totalCount: 41 } };
    const view = render(<SellerProductsPage />);
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(useSellerProducts).toHaveBeenLastCalledWith({ q: "", status: "", shopId: undefined, page: 3, limit: 20 });

    sellerProductsState.data = { data: [], meta: { nextCursor: null, hasNextPage: false, totalCount: 40 } };
    view.rerender(<SellerProductsPage />);
    await waitFor(() => expect(useSellerProducts).toHaveBeenLastCalledWith({ q: "", status: "", shopId: undefined, page: 2, limit: 20 }));
  });

  it("renders unanswered product questions and submits seller answers", () => {
    sellerProductsState = {
      data: {
        data: [{ ...products[0], status: "ACTIVE" }],
        meta: { nextCursor: null, hasNextPage: false },
      },
      error: null,
      isLoading: false,
    };
    sellerQuestionsByProductId = {
      prod_1: [{
        id: "question-1",
        productId: "prod_1",
        shopId: "shop_1",
        question: "Does this ship with a box?",
        status: "PUBLISHED",
        createdAt: "2026-01-04T00:00:00.000Z",
        user: { id: "buyer-1", name: "Jane Buyer" },
        answers: [],
      }],
    };

    render(<SellerProductsPage />);

    expect(screen.getByText("Product questions")).toBeTruthy();
    expect(screen.getByText("Does this ship with a box?")).toBeTruthy();
    expect(screen.getByRole("table").compareDocumentPosition(screen.getByText("Product questions")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText("Unanswered questions for up to six active products on this page.")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Answer question from Jane Buyer"), { target: { value: "Yes, retail box is included." } });
    fireEvent.click(screen.getByRole("button", { name: "Submit answer" }));

    expect(answerQuestionMutate).toHaveBeenCalledWith(
      { productId: "prod_1", questionId: "question-1", answer: "Yes, retail box is included." },
      expect.objectContaining({ onSuccess: expect.any(Function), onError: expect.any(Function) }),
    );
  });

  it("shows seller answer submission state", () => {
    sellerProductsState = {
      data: {
        data: [{ ...products[0], status: "ACTIVE" }],
        meta: { nextCursor: null, hasNextPage: false },
      },
      error: null,
      isLoading: false,
    };
    sellerQuestionsByProductId = {
      prod_1: [{
        id: "question-1",
        productId: "prod_1",
        shopId: "shop_1",
        question: "Is the fabric pre-shrunk?",
        status: "PUBLISHED",
        createdAt: "2026-01-04T00:00:00.000Z",
        user: { id: "buyer-1", name: "Jane Buyer" },
        answers: [],
      }],
    };
    sellerQuestionPending = true;

    render(<SellerProductsPage />);

    expect(screen.getByRole("button", { name: "Submitting..." })).toHaveProperty("disabled", true);
  });

  it("requires archive confirmation before calling archive mutation", () => {
    render(<SellerProductsPage />);

    fireEvent.click(screen.getByRole("button", { name: "Archive Cotton Shirt" }));
    expect(archiveMutate).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Archive product" }));

    expect(archiveMutate).toHaveBeenCalledWith("prod_1", expect.objectContaining({ onSuccess: expect.any(Function), onError: expect.any(Function) }));
  });

  it("prepares a draft from the new product route before opening Product Studio", () => {
    render(<SellerProductCreatePage />);

    expect(screen.getByRole("heading", { name: "Create product" })).toBeTruthy();
    expect(screen.getByText("Draft preparation")).toBeTruthy();
    expect(createMutate).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Untitled product draft" }),
      expect.objectContaining({ onSuccess: expect.any(Function), onError: expect.any(Function) }),
    );
  });

  it("gives repeated Thai drafts and retries distinct valid slugs without changing their title or shop", async () => {
    const { default: thaiMessages } = await import("../../../../messages/th.json");
    sellerLocale = "th";
    sellerSearchParams = "shopId=shop-2";
    createMutate.mockReset();
    createMutate.mockImplementationOnce((_input, options) => options.onError(new Error("Save failed")));
    const first = render(<SellerProductCreatePage />);
    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    first.unmount();
    render(<SellerProductCreatePage />);

    expect(createMutate).toHaveBeenCalledTimes(3);
    const inputs = createMutate.mock.calls.map(([input]) => input);
    for (const input of inputs) {
      expect(input).toEqual({
        title: thaiMessages.seller.editor.untitledDraft,
        shopId: "shop-2",
        slug: expect.stringMatching(/^draft-[a-z0-9]+(?:-[a-z0-9]+)*$/),
      });
    }
    expect(new Set(inputs.map(input => input.slug)).size).toBe(3);
    createMutate.mockReset();
  });

  it("redirects to Product Studio after draft creation succeeds", async () => {
    createMutate.mockImplementation((_input, options) => options.onSuccess({ id: "prod_new" }));
    render(<SellerProductCreatePage />);

    await waitFor(() => expect(push).toHaveBeenCalledWith("/en/seller/products/prod_new"));
  });

  it("creates the draft in the selected shop and preserves that shop when opening the editor", async () => {
    sellerSearchParams = "shopId=shop-2";
    createMutate.mockImplementation((_input, options) => options.onSuccess({ id: "prod_new" }));
    render(<SellerProductCreatePage />);
    expect(createMutate).toHaveBeenCalledWith({ title: "Untitled product draft", slug: expect.stringMatching(/^draft-[a-z0-9-]+$/), shopId: "shop-2" }, expect.objectContaining({ onSuccess: expect.any(Function) }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/en/seller/products/prod_new?shopId=shop-2"));
    createMutate.mockReset();
  });

  it("keeps the selected shop when canceling a clean Product Studio edit", () => {
    sellerSearchParams = "shopId=shop-2";
    render(<SellerProductEditPage productId="prod_1" />);
    fireEvent.click(screen.getAllByRole("button", { name: "Cancel" })[0]);
    expect(push).toHaveBeenCalledWith("/en/seller/products?shopId=shop-2");
  });

  it("renders edit form data and page-level retry state", async () => {
    render(<SellerProductEditPage productId="prod_1" />);

    expect(screen.getByRole("heading", { name: "Product Studio" })).toBeTruthy();
    expect(screen.getAllByDisplayValue("Cotton Shirt").length).toBeGreaterThan(0);
    expect(screen.getByText("1/10 images. Video limit: one MP4 or WebM up to 25MB.")).toBeTruthy();
    for (const section of ["Basics", "Category & Specs", "Media", "Variants", "Inventory", "Publish"]) {
      expect(screen.getByRole("link", { name: section })).toBeTruthy();
      expect(screen.getByRole("heading", { name: section })).toBeTruthy();
    }

    cleanup();
    sellerProductsState = { data: undefined, error: new Error("Load failed"), isLoading: false };
    render(<SellerProductEditPage productId="prod_1" />);

    expect(screen.getByText("Load failed")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => expect(refetch).toHaveBeenCalled());
  });

  it("shows required and optional category specs with inline readiness validation", () => {
    const missingSpecProduct = {
      ...products[0],
      attributes: [],
    };
    sellerProductsState = { data: { data: [missingSpecProduct], meta: { nextCursor: null, hasNextPage: false } }, error: null, isLoading: false };
    render(<SellerProductEditPage productId="prod_1" />);

    expect(screen.getByText("Required specs")).toBeTruthy();
    expect(screen.getByText("Optional specs")).toBeTruthy();
    expect(screen.getByText("Color is required.")).toBeTruthy();
    expect(screen.getByText(/Missing: required specs: Color/i)).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /publish/i }).every((button) => button.hasAttribute("disabled"))).toBe(true);

    fireEvent.change(screen.getByLabelText(/Color/), { target: { value: "Blue" } });
    expect(screen.queryByText("Color is required.")).toBeNull();
    expect(screen.getAllByRole("button", { name: /publish/i }).every((button) => !button.hasAttribute("disabled"))).toBe(true);
  });

  it("renders number, boolean, and multi-select category specs with helper text", () => {
    render(<SellerProductEditPage productId="prod_1" />);

    const weight = screen.getByLabelText(/^Weight \(kg\)$/);
    expect((weight as HTMLInputElement).type).toBe("number");
    expect(screen.getByText("Enter a numeric value in kg.")).toBeTruthy();

    expect(screen.getByText("Choose true or false.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "True" }));
    expect(screen.getByText("Enter one or more values separated by commas.")).toBeTruthy();
    expect(screen.getByLabelText("Material")).toBeInstanceOf(HTMLTextAreaElement);
  });

  it("renders category specs fetched from the category specs endpoint", () => {
    sellerCategories = [{ id: "cat_1", name: "Fashion", slug: "fashion", sortOrder: 0 }];
    sellerCategorySpecsById = { cat_1: categorySpecDefinitions };

    render(<SellerProductEditPage productId="prod_1" />);

    const weight = screen.getByLabelText(/^Weight \(kg\)$/);
    expect((weight as HTMLInputElement).type).toBe("number");
    expect(screen.getByText("Choose true or false.")).toBeTruthy();
    expect(screen.getByLabelText("Material")).toBeInstanceOf(HTMLTextAreaElement);
  });

  it("keeps category spec attributes in the save payload while additional specs stay free-form", () => {
    updateMutate.mockImplementation((_input, options) => options.onSuccess(products[0]));
    render(<SellerProductEditPage productId="prod_1" />);

    fireEvent.change(screen.getByLabelText(/^Weight \(kg\)$/), { target: { value: "1.5" } });
    fireEvent.click(screen.getByRole("button", { name: "False" }));
    fireEvent.change(screen.getByLabelText("Material"), { target: { value: "cotton, linen" } });
    fireEvent.change(screen.getByLabelText("Additional specifications"), { target: { value: "care|Care instructions|Machine wash cold" } });
    fireEvent.click(screen.getByRole("button", { name: "Save product" }));

    expect(updateMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        productId: "prod_1",
        attributes: expect.arrayContaining([
          expect.objectContaining({ attributeKey: "color", displayName: "Color", value: "Blue", isFilterable: true }),
          expect.objectContaining({ attributeKey: "weight", displayName: "Weight", value: "1.5", isFilterable: true }),
          expect.objectContaining({ attributeKey: "fragile", displayName: "Fragile", value: "false", isFilterable: true }),
          expect.objectContaining({ attributeKey: "material", displayName: "Material", value: "cotton, linen", isFilterable: true }),
          expect.objectContaining({ attributeKey: "care", displayName: "Care instructions", value: "Machine wash cold" }),
        ]),
      }),
      expect.objectContaining({ onSuccess: expect.any(Function), onError: expect.any(Function) }),
    );
  });

  it("prevents adding more than ten images before upload", () => {
    const fullImageProduct = { ...products[0], images: Array.from({ length: 10 }, (_, index) => ({ ...products[0].images[0], id: `img_${index}`, sortOrder: index })) };
    sellerProductsState = { data: { data: [fullImageProduct], meta: { nextCursor: null, hasNextPage: false } }, error: null, isLoading: false };
    render(<SellerProductEditPage productId="prod_1" />);

    fireEvent.change(screen.getByLabelText("Upload product images"), { target: { files: [new File(["x"], "extra.png", { type: "image/png" })] } });

    expect(screen.getByText("Product images are limited to 10. Remove an image before adding more.")).toBeTruthy();
    expect(uploadImageMutate).not.toHaveBeenCalled();
  });

  it("validates one product video with visible MIME and size feedback", () => {
    render(<SellerProductEditPage productId="prod_1" />);

    fireEvent.change(screen.getByLabelText("Upload product video"), { target: { files: [new File(["x"], "clip.mov", { type: "video/quicktime" })] } });
    expect(screen.getByText("Product video must be MP4 or WebM.")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Upload product video"), { target: { files: [new File([new Uint8Array(26 * 1024 * 1024)], "clip.mp4", { type: "video/mp4" })] } });
    expect(screen.getByText("Product video must be 25 MB or smaller.")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Upload product video"), { target: { files: [new File(["x"], "clip.mp4", { type: "video/mp4" })] } });
    expect(screen.getByText("clip.mp4")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Upload product video"), { target: { files: [new File(["x"], "second.mp4", { type: "video/mp4" })] } });
    expect(screen.getByText("Only one product video can be attached. Remove the current video before uploading another.")).toBeTruthy();
  });

  it("shows media upload errors and allows retry without clearing image form state", () => {
    uploadImageMutate.mockImplementation((_input, options) => options.onError(new Error("Upload failed")));
    render(<SellerProductEditPage productId="prod_1" />);

    fireEvent.change(screen.getByLabelText("Upload product images"), { target: { files: [new File(["x"], "front.png", { type: "image/png" })] } });
    fireEvent.change(screen.getAllByLabelText("Alt text").at(-1)!, { target: { value: "Front preview" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Save image" }).at(-1)!);

    expect(screen.getByText("Upload failed")).toBeTruthy();
    expect(screen.getByDisplayValue("Front preview")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
  });

  it("keeps exactly one primary image while reordering and removing media", () => {
    const multiImageProduct = {
      ...products[0],
      images: [
        products[0].images[0],
        { ...products[0].images[0], id: "img_2", url: "https://example.com/back.jpg", altText: "Cotton shirt back", sortOrder: 1, isPrimary: false },
      ],
    };
    sellerProductsState = { data: { data: [multiImageProduct], meta: { nextCursor: null, hasNextPage: false } }, error: null, isLoading: false };
    render(<SellerProductEditPage productId="prod_1" />);

    const primaryInputs = screen.getAllByRole("radio", { name: /primary/i });
    expect(primaryInputs.filter((input) => (input as HTMLInputElement).checked)).toHaveLength(1);

    fireEvent.click(primaryInputs[1]);
    expect(primaryInputs.filter((input) => (input as HTMLInputElement).checked)).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "Move image 2 up" }));
    expect(updateImageOrderMutate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Save image order" }));
    expect(updateImageOrderMutate).toHaveBeenCalledWith(
      expect.objectContaining({ productId: "prod_1", primaryImageId: "img_2" }),
      expect.objectContaining({ onSuccess: expect.any(Function), onError: expect.any(Function) }),
    );
  });

  it("edits variant stock with fields limited to allowed values", () => {
    updateVariantMutate.mockImplementation((_input, options) => options.onSuccess());
    render(<SellerProductEditPage productId="prod_1" />);

    fireEvent.change(screen.getByLabelText("Quantity on hand"), { target: { value: "14" } });
    fireEvent.change(screen.getByLabelText("Reorder level"), { target: { value: "3" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Save variant" })[0]);

    expect(updateVariantMutate).toHaveBeenCalledWith(
      expect.objectContaining({ productId: "prod_1", variantId: "var_1", sku: "SHIRT-1", price: 1299 }),
      expect.objectContaining({ onSuccess: expect.any(Function), onError: expect.any(Function) }),
    );
    expect(updateVariantStockMutate).toHaveBeenCalledWith(
      expect.objectContaining({ productId: "prod_1", variantId: "var_1", quantityOnHand: 14, reorderLevel: 3 }),
      expect.objectContaining({ onError: expect.any(Function) }),
    );
    expect(updateVariantStockMutate.mock.calls[0][0]).not.toHaveProperty("quantityReserved");
  });

  it("creates variants", () => {
    createVariantMutate.mockImplementation((_input, options) => options.onSuccess({ id: "var_new" }));
    render(<SellerProductEditPage productId="prod_1" />);
    fireEvent.click(screen.getByRole("button", { name: "Add variant" }));
    fireEvent.change(screen.getByLabelText("SKU", { selector: "#variant-sku-1" }), { target: { value: "SHIRT-2" } });
    fireEvent.change(screen.getByLabelText("Variant title", { selector: "#variant-title-1" }), { target: { value: "Medium" } });
    fireEvent.change(screen.getByLabelText("Price", { selector: "#variant-price-1" }), { target: { value: "15.50" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Save variant" })[1]);

    expect(createVariantMutate).toHaveBeenCalledWith(expect.objectContaining({ productId: "prod_1", sku: "SHIRT-2", price: 1550 }), expect.any(Object));
  });

  it.each([["0.29", 29], ["1.15", 115], ["1.000", 100], ["1e3", 100000], ["90071992547409.90", 9007199254740990], ["90071992547409.91", 9007199254740991]] as const)(
    "saves catalog price decimal text %s as exact minor units", (price, expected) => {
      render(<SellerProductEditPage productId="prod_1" />);
      fireEvent.change(screen.getByLabelText("Price", { selector: "#variant-price-0" }), { target: { value: price } });
      fireEvent.click(screen.getAllByRole("button", { name: "Save variant" })[0]);
      expect(updateVariantMutate).toHaveBeenCalledWith(
        expect.objectContaining({ productId: "prod_1", variantId: "var_1", price: expected }),
        expect.any(Object),
      );
    },
  );

  it("preserves the maximum safe catalog price when saving without editing its amount", () => {
    sellerProductsState = {
      data: { data: [{ ...products[0], variants: [{ ...products[0].variants[0], price: 9007199254740991 }] }], meta: { nextCursor: null, hasNextPage: false } },
      error: null, isLoading: false,
    };
    render(<SellerProductEditPage productId="prod_1" />);
    expect(screen.getByLabelText("Price", { selector: "#variant-price-0" }).getAttribute("value")).toBe("90071992547409.91");
    fireEvent.click(screen.getAllByRole("button", { name: "Save variant" })[0]);
    expect(updateVariantMutate).toHaveBeenCalledWith(expect.objectContaining({ price: 9007199254740991 }), expect.any(Object));
  });

  it("deletes variants after confirmation", () => {
    render(<SellerProductEditPage productId="prod_1" />);
    fireEvent.click(screen.getAllByRole("button", { name: "Delete variant" })[0]);
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Delete variant" }).at(-1)!);
    expect(deleteVariantMutate).toHaveBeenCalledWith({ productId: "prod_1", variantId: "var_1" }, expect.any(Object));
  });

  it("shows inventory as derived stock state with reserved quantity read-only and movement access", () => {
    render(<SellerProductEditPage productId="prod_1" />);

    expect(screen.getAllByText("On hand").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Reserved").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Available").length).toBeGreaterThan(0);
    expect(screen.getByText("On hand minus reserved")).toBeTruthy();
    expect((screen.getByLabelText("Quantity reserved") as HTMLInputElement).readOnly).toBe(true);
    expect(screen.getByRole("link", { name: "Movement history" }).getAttribute("href")).toBe("/en/seller/inventory?variantId=var_1");
  });

  it("generates variant rows, applies bulk values, and shows duplicate SKU errors inline", () => {
    render(<SellerProductEditPage productId="prod_1" />);

    fireEvent.click(screen.getByRole("button", { name: "Generate rows" }));
    expect(screen.getAllByText("Color: Blue").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "Add variant" }));
    fireEvent.change(screen.getByLabelText("SKU", { selector: "#variant-sku-1" }), { target: { value: "SHIRT-1" } });
    expect(screen.getAllByText("Duplicate SKU.").length).toBeGreaterThan(0);

    fireEvent.change(screen.getByLabelText("Bulk price"), { target: { value: "22.25" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply price" }));
    expect(screen.getAllByDisplayValue("22.25").length).toBeGreaterThan(0);

    fireEvent.change(screen.getByLabelText("Bulk stock"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply stock" }));
    expect(screen.getAllByText("Out of stock").length).toBeGreaterThan(0);

    fireEvent.click(screen.getAllByRole("button", { name: "Inactive" }).at(-1)!);
    fireEvent.click(screen.getByRole("button", { name: "Apply status" }));
    expect(screen.getAllByText("Inactive").length).toBeGreaterThan(0);
  }, 10_000);

  it("limits options to two axes and confirms removal when variants are affected", () => {
    render(<SellerProductEditPage productId="prod_1" />);

    fireEvent.click(screen.getByRole("button", { name: "Add option" }));
    expect(screen.getByRole("button", { name: "Add option" }).hasAttribute("disabled")).toBe(true);

    fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[1]);
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    expect(screen.getByText(/1 affected variant row/)).toBeTruthy();
    expect(screen.getAllByDisplayValue("Blue").length).toBeGreaterThan(0);
  }, 10_000);

  it("shows retry when draft preparation fails", async () => {
    createMutate.mockImplementation((_input, options) => options.onError(new Error("Save failed")));
    render(<SellerProductCreatePage />);

    expect(await screen.findByText("Save failed")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
  });

  it("publishes a ready draft directly and shows legacy moderation reasons", () => {
    render(<SellerProductEditPage productId="prod_1" />);

    fireEvent.click(screen.getAllByRole("button", { name: /publish/i })[0]);
    expect(publishMutate).toHaveBeenCalledWith("prod_1", expect.objectContaining({ onSuccess: expect.any(Function), onError: expect.any(Function) }));

    cleanup();
    render(<SellerProductEditPage productId="prod_2" />);
    expect(screen.getByText("Reason: Missing image proof")).toBeTruthy();
  });

  it("blocks publish when variant option combinations are duplicated", () => {
    const duplicateProduct = {
      ...products[0],
      variants: [
        products[0].variants[0],
        { ...products[0].variants[0], id: "var_2", sku: "SHIRT-2" },
      ],
    };
    sellerProductsState = { data: { data: [duplicateProduct], meta: { nextCursor: null, hasNextPage: false } }, error: null, isLoading: false };
    render(<SellerProductEditPage productId="prod_1" />);

    expect(screen.getAllByText("Duplicate variant option combination. Choose a unique option value set for each variant.").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: /publish/i }).every((button) => button.hasAttribute("disabled"))).toBe(true);
  });

  it("warns before unloading when any studio field has unsaved changes", () => {
    render(<SellerProductEditPage productId="prod_1" />);

    fireEvent.change(screen.getByLabelText("Alt text"), { target: { value: "Unsaved image description" } });
    const event = new Event("beforeunload", { cancelable: true });

    expect(window.dispatchEvent(event)).toBe(false);
    expect(event.defaultPrevented).toBe(true);
    expect(screen.getByText("Save state: Unsaved changes")).toBeTruthy();
  });

  it("exposes accessible status, errors, media dimensions, and form semantics", () => {
    render(<SellerProductEditPage productId="prod_1" />);

    const form = document.getElementById("seller-product-studio-form") as HTMLFormElement;
    const title = screen.getByLabelText("Title") as HTMLInputElement;
    const preview = screen.getByAltText("Cotton shirt front") as HTMLImageElement;
    const saveState = screen.getByText("Save state: Saved");

    expect(form.getAttribute("autocomplete")).toBe("off");
    expect(title.name).toBe("title");
    expect((screen.getByLabelText("Bulk price") as HTMLInputElement).name).toBe("bulkPrice");
    expect(screen.getByLabelText("Bulk price").className).toContain("tabular-nums");
    expect(preview.getAttribute("width")).toBe("800");
    expect(preview.getAttribute("height")).toBe("600");
    expect(preview.getAttribute("loading")).toBe("lazy");
    expect(saveState.getAttribute("aria-live")).toBe("polite");

    fireEvent.change(title, { target: { value: "" } });
    fireEvent.submit(form);
    expect(screen.getByRole("alert").textContent).toBe("Product title is required.");
    expect(document.activeElement).toBe(title);
  });
});

/** @vitest-environment jsdom */
import { StrictMode } from "react";
import { QueryClient, QueryClientProvider, useMutation } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Providers } from "#/providers";
import { SellerProductCreatePage, SellerProductEditPage } from "./SellerProductPages";

const mocks = vi.hoisted(() => ({
  create: vi.fn(), push: vi.fn(), success: vi.fn(),
  categories: [] as Array<{ id: string; name: string; slug: string }>,
  brands: [] as Array<{ id: string; name: string }>,
  session: { data: null as null | { user: { id: string }; session: { id: string } }, isPending: true },
  readSession: vi.fn(),
}));
vi.mock("#/lib/auth-client", () => ({ useSession: () => mocks.readSession() ?? mocks.session }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }), useSearchParams: () => new URLSearchParams() }));
vi.mock("#/i18n/client", () => ({ useTranslations: () => (key: string) => key, useLocale: () => "th" }));
vi.mock("#/i18n/navigation", () => ({ useLocalePath: () => (path: string) => `/th${path}` }));
vi.mock("./SellerShell", () => ({ SellerPageHeader: ({ title }: { title: string }) => <h1>{title}</h1> }));
vi.mock("../hooks/useSellerManage", () => {
  const product = { id: "product-1", title: "Test shirt", slug: "test-shirt", status: "DRAFT", categoryId: "category-1", brandId: "brand-1", images: [], variants: [], options: [], highlights: [], attributes: [] };
  const mutation = () => ({ mutate: vi.fn(), isPending: false });
  return {
    useCreateSellerProduct: () => useMutation({ mutationFn: mocks.create }),
    useSellerProduct: () => ({ data: product, isLoading: false }),
    useSellerProducts: () => ({ data: { data: [product] }, isLoading: false }),
    useSellerCategories: () => ({ data: mocks.categories, isLoading: !mocks.categories.length }),
    useSellerBrands: () => ({ data: mocks.brands, isLoading: !mocks.brands.length }),
    useSellerCategorySpecs: () => ({ data: [], isLoading: false }),
    useUpdateSellerProduct: mutation, useCreateSellerVariant: mutation,
    useUpdateSellerVariant: mutation, useDeleteSellerVariant: mutation,
    useUpdateSellerVariantStock: mutation, useUploadAndCreateSellerProductImage: mutation,
    useUpdateSellerProductImagesOrder: mutation, useUpdateSellerProductImage: mutation,
    useDeleteSellerProductImage: mutation, useUploadAndUpsertSellerProductVideo: mutation,
    useDeleteSellerProductVideo: mutation, useUpdateSellerProductOptions: mutation,
    usePublishSellerProduct: mutation,
  };
});
vi.mock("sonner", () => ({ toast: { success: mocks.success } }));
vi.mock("#/components/ui/sonner", () => ({ Toaster: () => null }));

afterEach(() => { cleanup(); vi.clearAllMocks(); mocks.readSession.mockReset(); mocks.session = { data: null, isPending: true }; });

it("waits for the stable session before creating one draft and opens it after async success", async () => {
  let resolve!: (value: { id: string }) => void;
  mocks.create.mockImplementation(() => new Promise((done) => { resolve = done; }));
  const view = render(<StrictMode><Providers><SellerProductCreatePage /></Providers></StrictMode>);
  await act(async () => {});
  expect(mocks.create).not.toHaveBeenCalled();
  mocks.session = { data: { user: { id: "seller-1" }, session: { id: "session-1" } }, isPending: false };
  view.rerender(<StrictMode><Providers><SellerProductCreatePage /></Providers></StrictMode>);
  await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1));
  await act(async () => resolve({ id: "draft-1" }));
  await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/th/seller/products/draft-1"));
  expect(mocks.create).toHaveBeenCalledTimes(1);
});


it("keeps stored category and brand when hidden native selects emit an empty hydration change", async () => {
  mocks.categories = [];
  mocks.brands = [];
  const client = new QueryClient();
  const view = render(<QueryClientProvider client={client}><SellerProductEditPage productId="product-1" /></QueryClientProvider>);
  await act(async () => {});
  mocks.categories = [{ id: "category-1", name: "Fashion", slug: "fashion" }];
  mocks.brands = [{ id: "brand-1", name: "Test brand" }];
  view.rerender(<QueryClientProvider client={client}><SellerProductEditPage productId="product-1" /></QueryClientProvider>);
  fireEvent.change(view.container.querySelector('select[name="categoryId"]')!, { target: { value: "" } });
  fireEvent.change(view.container.querySelector('select[name="brandId"]')!, { target: { value: "" } });
  await waitFor(() => expect(screen.getByRole("combobox", { name: "seller.products.labels.category" }).textContent).toBe("Fashion"));
  expect(screen.getByRole("combobox", { name: "seller.products.labels.brand" }).textContent).toBe("Test brand");
  expect(screen.queryByText(/seller.editor.unsaved/)).toBeNull();
});


it("does not navigate or announce a draft that finishes after leaving the page", async () => {
  let resolve!: (value: { id: string }) => void;
  mocks.create.mockImplementation(() => new Promise((done) => { resolve = done; }));
  mocks.session = { data: { user: { id: "seller-1" }, session: { id: "session-1" } }, isPending: false };
  const view = render(<StrictMode><Providers><SellerProductCreatePage /></Providers></StrictMode>);
  await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1));
  view.unmount();
  await act(async () => resolve({ id: "draft-after-exit" }));
  expect(mocks.push).not.toHaveBeenCalled();
  expect(mocks.success).not.toHaveBeenCalled();
});


it("does not create in the anonymous query tree when another auth subscriber has already resolved", async () => {
  let resolve!: (value: { id: string }) => void;
  mocks.create.mockImplementation(() => new Promise((done) => { resolve = done; }));
  const resolved = { data: { user: { id: "seller-1" }, session: { id: "session-1" } }, isPending: false };
  mocks.readSession.mockReturnValueOnce({ data: null, isPending: true }).mockReturnValue(resolved);
  const view = render(<Providers><SellerProductCreatePage /></Providers>);
  await act(async () => {});
  expect(mocks.create).not.toHaveBeenCalled();
  view.rerender(<Providers><SellerProductCreatePage /></Providers>);
  await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1));
  await act(async () => resolve({ id: "committed-session-draft" }));
  await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/th/seller/products/committed-session-draft"));
  expect(mocks.create).toHaveBeenCalledTimes(1);
});

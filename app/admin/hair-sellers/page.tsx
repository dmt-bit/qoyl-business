import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import AdminSidebar from "@/components/admin/AdminSidebar";
import { setHairProductStatus } from "@/app/admin/actions";

export const dynamic = "force-dynamic";

type Account = {
  id: string;
  company_name: string;
  contact_name: string;
  email: string;
  status: string;
  created_at: string;
  stripe_customer_id: string | null;
  products: Product[];
};

type Product = {
  id: string;
  product_name: string;
  product_url: string | null;
  hair_type: string;
  available_colors: string[];
  price_per_pack_usd: number;
  in_stock: boolean;
  product_status: string;
  created_at: string;
};

const STATUS_COLOR: Record<string, string> = {
  pending_review: "#C4831A",
  approved: "#2D7A3D",
  rejected: "#B03030",
  active: "#2D7A3D",
  suspended: "#B03030",
};

function Pill({ status }: { status: string }) {
  const color = STATUS_COLOR[status] ?? "#888";
  return (
    <span
      className="inline-block px-2 py-0.5 font-mono text-[8px] lowercase"
      style={{ border: `1px solid ${color}`, color }}
    >
      {status.replace(/_/g, " ")}
    </span>
  );
}

export default async function AdminHairSellersPage({
  searchParams,
}: {
  searchParams: { password?: string };
}) {
  const password = searchParams.password ?? "";
  const authorized = password.length > 0 && password === process.env.ADMIN_PASSWORD;

  if (!authorized) {
    return (
      <div className="flex min-h-screen items-center justify-center px-6">
        <form action="/admin/hair-sellers" method="get" className="w-full max-w-sm">
          <h1 className="mb-6 text-center font-serif text-2xl text-cream">Admin access</h1>
          <input
            type="password"
            name="password"
            placeholder="Password"
            autoFocus
            className="w-full rounded-md border border-warm/15 bg-warm/[0.04] px-4 py-3 text-cream placeholder:text-muted focus:border-bronze focus:outline-none"
          />
          <button
            type="submit"
            className="mt-4 w-full rounded-full bg-bronze px-8 py-3 text-sm font-medium uppercase tracking-wider text-dark transition-colors hover:bg-bronze2"
          >
            Enter
          </button>
        </form>
      </div>
    );
  }

  const admin = getSupabaseAdmin();

  // Load all hair seller accounts + their products.
  const { data: accountRows } = await admin
    .from("fake_hair_brand_accounts")
    .select("id, company_name, contact_name, email, status, created_at, stripe_customer_id")
    .order("created_at", { ascending: false });

  const { data: productRows } = await admin
    .from("fake_hair_products")
    .select("id, brand_id, product_name, product_url, hair_type, available_colors, price_per_pack_usd, in_stock, product_status, created_at")
    .order("created_at", { ascending: false });

  // Group products by brand_id.
  const productsByBrand = new Map<string, Product[]>();
  for (const p of productRows ?? []) {
    if (!productsByBrand.has(p.brand_id)) productsByBrand.set(p.brand_id, []);
    productsByBrand.get(p.brand_id)!.push(p as Product);
  }

  const accounts: Account[] = (accountRows ?? []).map((a) => ({
    ...a,
    products: productsByBrand.get(a.id) ?? [],
  }));

  const pendingProductCount = (productRows ?? []).filter((p) => p.product_status === "pending_review").length;

  return (
    <div className="flex min-h-screen flex-col bg-white sm:flex-row">
      <AdminSidebar password={password} active="hair-sellers" />
      <main className="min-w-0 flex-1 px-6 py-10 sm:px-10">
        <h1 className="text-2xl font-bold lowercase tracking-[-0.5px] text-[#0a0a0a]">hair sellers</h1>
        <p className="mt-1 text-sm text-[#666]">
          paid accounts and their product review queue.
          {pendingProductCount > 0 && (
            <span className="ml-2 font-medium text-[#C4831A]">
              {pendingProductCount} product{pendingProductCount === 1 ? "" : "s"} awaiting review
            </span>
          )}
        </p>

        <div className="mt-8 space-y-8">
          {accounts.length === 0 && (
            <p className="text-sm text-[#888]">No hair seller accounts yet.</p>
          )}
          {accounts.map((account) => {
            const pending = account.products.filter((p) => p.product_status === "pending_review");
            const approved = account.products.filter((p) => p.product_status === "approved");
            const rejected = account.products.filter((p) => p.product_status === "rejected");

            return (
              <div key={account.id} className="border border-[#0a0a0a]">
                {/* Account header */}
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#0a0a0a] bg-[#f5f5f5] px-5 py-4">
                  <div>
                    <p className="font-bold lowercase text-[#0a0a0a]">{account.company_name}</p>
                    <p className="mt-0.5 font-mono text-[10px] text-[#666]">
                      {account.email} · {account.contact_name}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-[#aaa]">
                      joined {new Date(account.created_at).toLocaleDateString()}
                      {account.stripe_customer_id && ` · stripe: ${account.stripe_customer_id.slice(0, 14)}…`}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Pill status={account.status} />
                    <span className="font-mono text-[10px] text-[#888]">
                      {account.products.length} product{account.products.length === 1 ? "" : "s"}
                      {pending.length > 0 && ` · ${pending.length} pending`}
                    </span>
                  </div>
                </div>

                {/* Product list */}
                {account.products.length === 0 ? (
                  <p className="px-5 py-4 text-sm text-[#888]">No products uploaded yet.</p>
                ) : (
                  <table className="min-w-full text-left text-sm">
                    <thead className="border-b border-[#e8e8e8] bg-[#fafafa] font-mono text-[9px] uppercase tracking-wider text-[#888]">
                      <tr>
                        <th className="px-5 py-2">product</th>
                        <th className="px-5 py-2">hair type</th>
                        <th className="px-5 py-2">colors</th>
                        <th className="px-5 py-2">price</th>
                        <th className="px-5 py-2">stock</th>
                        <th className="px-5 py-2">status</th>
                        <th className="px-5 py-2">actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {account.products.map((product) => (
                        <tr key={product.id} className="border-t border-[#e8e8e8]">
                          <td className="px-5 py-3 font-medium text-[#0a0a0a]">
                            {product.product_url ? (
                              <a
                                href={product.product_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="underline underline-offset-2"
                              >
                                {product.product_name}
                              </a>
                            ) : (
                              product.product_name
                            )}
                          </td>
                          <td className="px-5 py-3 font-mono text-xs text-[#444]">{product.hair_type}</td>
                          <td className="px-5 py-3 text-xs text-[#444]">
                            {(product.available_colors ?? []).join(", ") || "—"}
                          </td>
                          <td className="px-5 py-3 font-mono text-xs text-[#444]">
                            ${product.price_per_pack_usd}/pack
                          </td>
                          <td className="px-5 py-3 text-xs">
                            <span className={product.in_stock ? "text-[#2D7A3D]" : "text-[#888]"}>
                              {product.in_stock ? "in stock" : "out"}
                            </span>
                          </td>
                          <td className="px-5 py-3">
                            <Pill status={product.product_status} />
                          </td>
                          <td className="px-5 py-3">
                            <div className="flex gap-3">
                              {product.product_status !== "approved" && (
                                <form action={setHairProductStatus}>
                                  <input type="hidden" name="password" value={password} />
                                  <input type="hidden" name="product_id" value={product.id} />
                                  <input type="hidden" name="status" value="approved" />
                                  <button type="submit" className="text-xs text-[#2D7A3D] underline">
                                    approve
                                  </button>
                                </form>
                              )}
                              {product.product_status !== "rejected" && (
                                <form action={setHairProductStatus}>
                                  <input type="hidden" name="password" value={password} />
                                  <input type="hidden" name="product_id" value={product.id} />
                                  <input type="hidden" name="status" value="rejected" />
                                  <button type="submit" className="text-xs text-[#B03030] underline">
                                    reject
                                  </button>
                                </form>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}

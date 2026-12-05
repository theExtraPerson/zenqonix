import { getAdminData } from "@/lib/admin";
import { PlanForm } from "@/components/admin/PlanForm";

export default async function AdminPlans() {
  const d = await getAdminData();
  const plans = (d?.plans ?? []).slice().sort((a: any, b: any) => a.sort_order - b.sort_order);

  return (
    <div>
      <h2 className="mb-1 text-lg font-bold">Products</h2>
      <p className="mb-4 text-sm text-muted-foreground">
        Editing a product does not rewrite live cycles — activated investments keep their snapshot.
      </p>

      <div className="mb-4">
        <PlanForm />
      </div>

      <div className="space-y-3">
        {plans.map((p: any) => (
          <PlanForm key={p.slug} plan={p} />
        ))}
      </div>
    </div>
  );
}

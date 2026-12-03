"use client";

import { useState, type FormEvent } from "react";
import { Eye, EyeOff, Plus, Tag } from "lucide-react";
import { useAuth } from "@webfudge/auth/components";
import { Alert, Badge, Button, Card, CardBody, CardHeader, EmptyState, Field, Input, PageHeader, Select, Spinner, Table, Td, Th, Tr } from "@webfudge/ui";
import type { BookCategory } from "@webfudge/utils/api";
import { errorMessage, useApi, useResource } from "@/lib/api";

const KIND = { in: { label: "Money in", tone: "ok" }, out: { label: "Money out", tone: "risk" }, both: { label: "Either", tone: "navy" } } as const;

export default function SettingsPage() {
  const api = useApi();
  const { hasRole } = useAuth();
  const canEdit = hasRole("owner", "accountant");
  const categories = useResource<{ data: BookCategory[] }>("/books/categories");
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"in" | "out">("out");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rows = categories.data?.data ?? [];

  async function add(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.post("/books/categories", { name, kind });
      setName("");
      categories.reload();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  async function toggle(category: BookCategory) {
    setError(null);
    try {
      await api.put(`/books/categories/${category.id}`, { isActive: !category.isActive });
      categories.reload();
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  return (
    <div className="grid gap-6">
      <PageHeader title="Settings" description="The categories every transaction is filed under." />

      <Card className="overflow-hidden">
        <CardHeader icon={Tag} title="Categories" description="What a transaction was for. Hide one you no longer use: old entries keep it." />
        {canEdit && (
          <CardBody className="border-b border-gray-100">
            <form onSubmit={add} className="grid gap-3 sm:grid-cols-[1fr_180px_auto] sm:items-end" noValidate>
              <Field label="New category" htmlFor="cat-name">
                <Input id="cat-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Like Water cans, Courier" />
              </Field>
              <Field label="Used for" htmlFor="cat-kind">
                <Select id="cat-kind" value={kind} onChange={(event) => setKind(event.target.value as "in" | "out")}>
                  <option value="out">Money out</option>
                  <option value="in">Money in</option>
                </Select>
              </Field>
              <Button type="submit" loading={busy} disabled={!name.trim()}>
                <Plus className="size-4" aria-hidden />
                Add
              </Button>
            </form>
            {error && (
              <Alert tone="risk" className="mt-3">
                {error}
              </Alert>
            )}
          </CardBody>
        )}
        {categories.loading && !categories.data ? (
          <div className="grid place-items-center p-10 text-navy">
            <Spinner />
          </div>
        ) : !rows.length ? (
          <EmptyState icon={Tag} title="No categories yet" />
        ) : (
          <Table minWidth={620}>
            <thead>
              <tr>
                <Th>Category</Th>
                <Th>Used for</Th>
                <Th align="right">Entries</Th>
                <Th>Status</Th>
                {canEdit && (
                  <Th>
                    <span className="sr-only">Actions</span>
                  </Th>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((category) => (
                <Tr key={category.id} className={category.isActive ? undefined : "opacity-60"}>
                  <Td className="font-semibold text-ink">
                    {category.name}
                    {category.isSystem && <Badge tone="gold" className="ml-2">Used by the books</Badge>}
                  </Td>
                  <Td>
                    <Badge tone={KIND[category.kind].tone}>{KIND[category.kind].label}</Badge>
                  </Td>
                  <Td align="right" className="tabular-nums">
                    {category.uses || "—"}
                  </Td>
                  <Td>{category.isActive ? "In use" : "Hidden"}</Td>
                  {canEdit && (
                    <Td align="right">
                      {!category.isSystem && (
                        <Button size="sm" variant="ghost" onClick={() => toggle(category)}>
                          {category.isActive ? <EyeOff className="size-3.5" aria-hidden /> : <Eye className="size-3.5" aria-hidden />}
                          {category.isActive ? "Hide" : "Show"}
                        </Button>
                      )}
                    </Td>
                  )}
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}

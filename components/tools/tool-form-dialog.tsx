"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "convex/react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { CATEGORIES, CONDITIONS, LIMITS } from "@/convex/lib/constants";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Counter, Field, Input, Textarea } from "@/components/ui/form";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";
import { CategoryIcon } from "./category";

const categoryValues = CATEGORIES.map((c) => c.value) as [Category, ...Category[]];
const conditionValues = CONDITIONS.map((c) => c.value) as [Condition, ...Condition[]];
type Category = (typeof CATEGORIES)[number]["value"];
type Condition = (typeof CONDITIONS)[number]["value"];

const schema = z.object({
  name: z
    .string()
    .trim()
    .min(LIMITS.toolName.min, "Give it a name neighbors will recognize.")
    .max(LIMITS.toolName.max, `Keep the name under ${LIMITS.toolName.max} characters.`),
  category: z.enum(categoryValues, { error: "Pick the closest category." }),
  condition: z.enum(conditionValues, { error: "How is it holding up?" }),
  description: z
    .string()
    .trim()
    .min(LIMITS.description.min, "A sentence or two helps people decide.")
    .max(LIMITS.description.max, `Keep it under ${LIMITS.description.max} characters.`),
});

type Values = z.infer<typeof schema>;

export function ToolFormDialog({
  trigger,
  tool,
  open: controlledOpen,
  onOpenChange,
}: {
  trigger?: ReactNode;
  tool?: Values & { _id: Id<"tools"> };
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;
  const setOpen = onOpenChange ?? setUncontrolledOpen;
  const router = useRouter();
  const create = useMutation(api.tools.create);
  const update = useMutation(api.tools.update);
  const { run, isPending } = useAction();

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: tool
      ? {
          name: tool.name,
          category: tool.category,
          condition: tool.condition,
          description: tool.description,
        }
      : { name: "", description: "" },
  });
  const { errors } = form.formState;
  const [condition, description] = useWatch({
    control: form.control,
    name: ["condition", "description"],
  });

  async function submit(values: Values) {
    if (tool) {
      const result = await run(
        "save",
        () => update({ toolId: tool._id, ...values }),
        "Listing updated.",
      );
      if (result.ok) setOpen(false);
      return;
    }
    const result = await run("save", () => create(values));
    if (!result.ok) return;
    setOpen(false);
    form.reset({ name: "", description: "" });
    toast.success("It's on the board.", {
      description: "Neighbors can request it from now on.",
      action: { label: "View", onClick: () => router.push(`/tools/${result.value}`) },
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent
        title={tool ? "Edit listing" : "List a tool"}
        description={
          tool ? undefined : "Neighbors see the name, category, condition and your description."
        }
      >
        <form onSubmit={form.handleSubmit(submit)} className="space-y-5" noValidate>
          <Field label="What is it?" htmlFor="tool-name" error={errors.name?.message}>
            <Input
              id="tool-name"
              placeholder="Cordless drill, folding ladder, pasta machine…"
              autoComplete="off"
              aria-invalid={!!errors.name}
              {...form.register("name")}
            />
          </Field>

          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Category</legend>
            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
              {CATEGORIES.map((c) => (
                <label
                  key={c.value}
                  className="group relative flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border border-line bg-white px-1 py-2.5 text-center text-[12px] leading-tight text-ink-2 transition-colors hover:border-ink-3 has-[:checked]:border-cobalt has-[:checked]:bg-cobalt-soft has-[:checked]:text-cobalt has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-cobalt"
                >
                  <input
                    type="radio"
                    value={c.value}
                    className="sr-only"
                    {...form.register("category")}
                  />
                  <CategoryIcon category={c.value} className="size-[18px]" />
                  {c.label}
                </label>
              ))}
            </div>
            {errors.category && (
              <p className="mt-1.5 text-[13px] text-brick">{errors.category.message}</p>
            )}
          </fieldset>

          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Condition</legend>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {CONDITIONS.map((c) => (
                <label
                  key={c.value}
                  className="cursor-pointer rounded-xl border border-line bg-white px-2 py-2 text-center text-[13px] font-medium text-ink-2 transition-colors hover:border-ink-3 has-[:checked]:border-cobalt has-[:checked]:bg-cobalt-soft has-[:checked]:text-cobalt has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-cobalt"
                >
                  <input
                    type="radio"
                    value={c.value}
                    className="sr-only"
                    {...form.register("condition")}
                  />
                  {c.label}
                </label>
              ))}
            </div>
            <p className={cn("mt-1.5 text-[13px]", errors.condition ? "text-brick" : "text-ink-3")}>
              {errors.condition?.message ??
                CONDITIONS.find((c) => c.value === condition)?.hint ??
                "Be honest. It saves awkward conversations later."}
            </p>
          </fieldset>

          <Field
            label="A line about it"
            htmlFor="tool-description"
            error={errors.description?.message}
            aside={<Counter value={description?.length ?? 0} max={LIMITS.description.max} />}
          >
            <Textarea
              id="tool-description"
              placeholder="What's included, anything to watch out for, when it's easiest to pick up."
              aria-invalid={!!errors.description}
              {...form.register("description")}
            />
          </Field>

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={isPending("save")}>
              {tool ? "Save changes" : "Put it on the board"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, motion } from "framer-motion";
import {
  ClockIcon,
  Loader2Icon,
  PlusIcon,
  RepeatIcon,
  SparklesIcon,
} from "lucide-react";
import { cn } from "cn";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useCreateQuest } from "@/hooks/quests/use-quests";
import {
  questTypeSchema,
  type CategoryDto,
  type CreateQuestPayload,
  type QuestDto,
  type QuestType,
} from "@/types/quest.types";

const createFormSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Title is required.")
      .max(120, "Title must be 120 characters or fewer."),
    description: z
      .string()
      .max(2000, "Description must be 2000 characters or fewer."),
    categoryId: z.string(),
    type: questTypeSchema,
    timesPerWeek: z.string(),
    reminderTime: z.string(),
  })
  .superRefine((values, ctx) => {
    if (values.type === "REPEAT") {
      if (values.timesPerWeek.trim() !== "") {
        const parsed = Number(values.timesPerWeek);
        if (!Number.isInteger(parsed) || parsed < 1 || parsed > 7) {
          ctx.addIssue({
            code: "custom",
            path: ["timesPerWeek"],
            message: "Enter a whole number from 1 to 7.",
          });
        }
      }
      if (
        values.reminderTime.trim() !== "" &&
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(values.reminderTime.trim())
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["reminderTime"],
          message: "Use 24 hour HH:mm format.",
        });
      }
    }
  });

type CreateFormValues = z.infer<typeof createFormSchema>;

const NONE_CATEGORY_VALUE = "__NONE__";

const TYPE_OPTIONS: { value: QuestType; label: string }[] = [
  { value: "ONCE", label: "Once" },
  { value: "GROWTH", label: "Growth" },
  { value: "REPEAT", label: "Repeat" },
];

interface QuestCreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: CategoryDto[];
  parentQuest?: QuestDto | null;
  onCreated?: (created: QuestDto) => void;
}

export function QuestCreateDialog({
  open,
  onOpenChange,
  categories,
  parentQuest = null,
  onCreated,
}: QuestCreateDialogProps) {
  const { mutate: createQuest, isPending } = useCreateQuest();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const form = useForm<CreateFormValues>({
    resolver: zodResolver(createFormSchema),
    defaultValues: {
      title: "",
      description: "",
      categoryId: NONE_CATEGORY_VALUE,
      type: "ONCE",
      timesPerWeek: "3",
      reminderTime: "",
    },
  });

  useEffect(() => {
    if (open) {
      form.reset({
        title: "",
        description: "",
        categoryId: parentQuest?.categoryId ?? NONE_CATEGORY_VALUE,
        type: "ONCE",
        timesPerWeek: "3",
        reminderTime: "",
      });
    }
  }, [open, parentQuest, form]);

  const watchedType = useWatch({ control: form.control, name: "type" });
  const watchedCategoryId = useWatch({
    control: form.control,
    name: "categoryId",
  });

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setSubmitError(null);
    }
    onOpenChange(nextOpen);
  };

  const handleSubmit = form.handleSubmit((values) => {
    setSubmitError(null);
    const payload: CreateQuestPayload = {
      title: values.title.trim(),
      parentId: parentQuest ? parentQuest.id : null,
      categoryId:
        values.categoryId === NONE_CATEGORY_VALUE ? null : values.categoryId,
      description:
        values.description.trim() === "" ? null : values.description,
      type: values.type,
    };

    if (values.type === "REPEAT") {
      payload.timesPerWeek =
        values.timesPerWeek.trim() === "" ? 3 : Number(values.timesPerWeek);
      payload.reminderTime =
        values.reminderTime.trim() === "" ? null : values.reminderTime.trim();
    }

    createQuest(payload, {
      onSuccess: (created) => {
        toast.add({
          title: parentQuest ? "Step added" : "Quest added",
          type: "success",
        });
        onCreated?.(created);
        handleOpenChange(false);
      },
      onError: (error: Error) => {
        setSubmitError(
          error.message ||
            (parentQuest
              ? "Could not add step."
              : "Could not add quest."),
        );
      },
    });
  });

  const categoryLabel =
    watchedCategoryId === NONE_CATEGORY_VALUE
      ? "Uncategorized"
      : (categories.find((c) => c.id === watchedCategoryId)?.name ??
        "Uncategorized");

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent variant="liquid" className="sm:max-w-lg">
        <DialogHeader className="pr-8">
          <DialogTitle className="flex items-center gap-2 text-lg">
            <SparklesIcon
              className="size-4 text-primary"
              aria-hidden="true"
            />
            {parentQuest ? "Add step" : "New Quest"}
          </DialogTitle>
          <DialogDescription>
            {parentQuest ? (
              <>
                Create a nested step under{" "}
                <strong className="text-foreground">{parentQuest.title}</strong>
                .
              </>
            ) : (
              "Capture a goal, habit, or project you want to move forward."
            )}
          </DialogDescription>
        </DialogHeader>

        <form
          id="quest-create-form"
          onSubmit={handleSubmit}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="quest-create-title">Title</Label>
            <Input
              id="quest-create-title"
              autoFocus
              disabled={isPending}
              {...form.register("title")}
              aria-invalid={Boolean(form.formState.errors.title)}
              placeholder={
                parentQuest
                  ? "What is the next concrete step?"
                  : "e.g. Launch my portfolio site"
              }
              className="bg-surface-field/85"
            />
            {form.formState.errors.title && (
              <p role="alert" className="text-xs text-destructive">
                {form.formState.errors.title.message}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="quest-create-description">
              Notes{" "}
              <span className="font-normal text-muted-foreground">
                (optional)
              </span>
            </Label>
            <Textarea
              id="quest-create-description"
              rows={3}
              disabled={isPending}
              {...form.register("description")}
              aria-invalid={Boolean(form.formState.errors.description)}
              placeholder="Add context, links, or what done looks like..."
              className="resize-y bg-surface-field/85"
            />
            {form.formState.errors.description && (
              <p role="alert" className="text-xs text-destructive">
                {form.formState.errors.description.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label>Type</Label>
              <div
                role="radiogroup"
                aria-label="Quest type"
                className="flex h-9 items-center gap-1 rounded-full border border-border/60 bg-surface-field/70 p-0.5"
              >
                {TYPE_OPTIONS.map((option) => {
                  const selected = watchedType === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={isPending}
                      onClick={() =>
                        form.setValue("type", option.value, {
                          shouldDirty: true,
                        })
                      }
                      className={cn(
                        "relative flex-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        selected
                          ? "text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {selected && (
                        <motion.span
                          layoutId="create-dialog-type-pill"
                          transition={{
                            type: "spring",
                            stiffness: 480,
                            damping: 32,
                          }}
                          className="absolute inset-0 rounded-full bg-primary"
                        />
                      )}
                      <span className="relative z-10">{option.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="quest-create-category">Category</Label>
              <Select
                value={watchedCategoryId}
                onValueChange={(value) => {
                  if (typeof value === "string") {
                    form.setValue("categoryId", value, { shouldDirty: true });
                  }
                }}
              >
                <SelectTrigger
                  id="quest-create-category"
                  className="bg-surface-field/85"
                >
                  <SelectValue placeholder="Uncategorized">
                    {categoryLabel}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE_CATEGORY_VALUE}>
                    Uncategorized
                  </SelectItem>
                  {categories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      <span className="flex items-center gap-2">
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: category.color }}
                          aria-hidden="true"
                        />
                        <span>{category.name}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <AnimatePresence initial={false}>
            {watchedType === "REPEAT" && (
              <motion.div
                key="create-repeat-fields"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden"
              >
                <div className="grid grid-cols-1 gap-4 rounded-xl border border-border/55 bg-foreground/[0.03] p-3.5 sm:grid-cols-2">
                  <div className="flex flex-col gap-2">
                    <Label
                      htmlFor="quest-create-times-per-week"
                      className="flex items-center gap-1.5 text-xs"
                    >
                      <RepeatIcon
                        className="size-3.5 text-muted-foreground"
                        aria-hidden="true"
                      />
                      Times per week
                    </Label>
                    <Input
                      id="quest-create-times-per-week"
                      type="number"
                      min={1}
                      max={7}
                      step={1}
                      disabled={isPending}
                      {...form.register("timesPerWeek")}
                      aria-invalid={Boolean(
                        form.formState.errors.timesPerWeek,
                      )}
                      className="bg-surface-field/85"
                    />
                    {form.formState.errors.timesPerWeek && (
                      <p role="alert" className="text-xs text-destructive">
                        {form.formState.errors.timesPerWeek.message}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col gap-2">
                    <Label
                      htmlFor="quest-create-reminder-time"
                      className="flex items-center gap-1.5 text-xs"
                    >
                      <ClockIcon
                        className="size-3.5 text-muted-foreground"
                        aria-hidden="true"
                      />
                      Reminder (HH:mm)
                    </Label>
                    <Input
                      id="quest-create-reminder-time"
                      type="time"
                      disabled={isPending}
                      {...form.register("reminderTime")}
                      aria-invalid={Boolean(
                        form.formState.errors.reminderTime,
                      )}
                      className="bg-surface-field/85"
                    />
                    {form.formState.errors.reminderTime && (
                      <p role="alert" className="text-xs text-destructive">
                        {form.formState.errors.reminderTime.message}
                      </p>
                    )}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {submitError && (
            <p role="alert" className="text-xs text-destructive">
              {submitError}
            </p>
          )}
        </form>

        <DialogFooter className="mt-1">
          <Button
            type="button"
            variant="ghost"
            onClick={() => handleOpenChange(false)}
            disabled={isPending}
            className="rounded-full"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="quest-create-form"
            disabled={isPending}
            className="gap-1.5 rounded-full px-5"
          >
            {isPending ? (
              <Loader2Icon
                className="size-3.5 animate-spin"
                aria-hidden="true"
              />
            ) : (
              <PlusIcon className="size-4" aria-hidden="true" />
            )}
            {parentQuest ? "Add step" : "Create Quest"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

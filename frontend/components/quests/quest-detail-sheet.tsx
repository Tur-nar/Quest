"use client";

import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRightLeftIcon,
  CalendarIcon,
  ClockIcon,
  Loader2Icon,
  PlusIcon,
  RepeatIcon,
  Trash2Icon,
} from "lucide-react";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useQuestDetail, useUpdateQuest } from "@/hooks/quests/use-quests";
import {
  isValidCalendarDate,
  questStatusSchema,
  questTypeSchema,
  type CategoryDto,
  type QuestDto,
  type UpdateQuestPayload,
} from "@/types/quest.types";

const detailFormSchema = z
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
    status: questStatusSchema,
    timesPerWeek: z.string(),
    reminderTime: z.string(),
    doneOn: z.string(),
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

    if (values.status === "DONE" && values.doneOn.trim() !== "") {
      if (!isValidCalendarDate(values.doneOn.trim())) {
        ctx.addIssue({
          code: "custom",
          path: ["doneOn"],
          message: "Enter a valid YYYY-MM-DD calendar date.",
        });
      }
    }
  });

type DetailFormValues = z.infer<typeof detailFormSchema>;

const NONE_CATEGORY_VALUE = "__NONE__";

interface QuestDetailSheetProps {
  quest: QuestDto | null;
  categories: CategoryDto[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAddStep: (parentId: string) => void;
  onMove: (quest: QuestDto) => void;
  onDelete: (quest: QuestDto) => void;
}

export function QuestDetailSheet({
  quest,
  categories,
  open,
  onOpenChange,
  onAddStep,
  onMove,
  onDelete,
}: QuestDetailSheetProps) {
  const { mutate: updateQuest, isPending } = useUpdateQuest();
  const { data: detail } = useQuestDetail(open && quest ? quest.id : null);

  const form = useForm<DetailFormValues>({
    resolver: zodResolver(detailFormSchema),
    defaultValues: {
      title: "",
      description: "",
      categoryId: NONE_CATEGORY_VALUE,
      type: "ONCE",
      status: "ACTIVE",
      timesPerWeek: "3",
      reminderTime: "",
      doneOn: "",
    },
  });

  useEffect(() => {
    if (!quest || !open) {
      return;
    }
    form.reset({
      title: quest.title,
      description: quest.description ?? "",
      categoryId: quest.categoryId ?? NONE_CATEGORY_VALUE,
      type: quest.type,
      status: quest.status,
      timesPerWeek:
        quest.timesPerWeek !== null ? String(quest.timesPerWeek) : "3",
      reminderTime: quest.reminderTime ?? "",
      doneOn: quest.doneOn ?? "",
    });
  }, [quest, open, form]);

  const watchedType = useWatch({ control: form.control, name: "type" });
  const watchedStatus = useWatch({ control: form.control, name: "status" });
  const watchedCategoryId = useWatch({
    control: form.control,
    name: "categoryId",
  });

  const handleSubmit = form.handleSubmit((values) => {
    if (!quest) {
      return;
    }

    const payload: UpdateQuestPayload = {
      title: values.title.trim(),
      description:
        values.description.trim() === "" ? null : values.description,
      categoryId:
        values.categoryId === NONE_CATEGORY_VALUE ? null : values.categoryId,
      type: values.type,
      status: values.status,
    };

    if (values.type === "REPEAT") {
      payload.timesPerWeek =
        values.timesPerWeek.trim() === "" ? 3 : Number(values.timesPerWeek);
      payload.reminderTime =
        values.reminderTime.trim() === "" ? null : values.reminderTime.trim();
    }

    if (values.status === "DONE") {
      payload.doneOn =
        values.doneOn.trim() === "" ? null : values.doneOn.trim();
    }

    updateQuest(
      { id: quest.id, payload },
      {
        onSuccess: () => {
          toast.add({ title: "Quest saved", type: "success" });
          onOpenChange(false);
        },
        onError: (error: Error) => {
          toast.add({
            title: error.message || "Could not save quest.",
            type: "error",
          });
        },
      },
    );
  });

  const categoryLabel =
    watchedCategoryId === NONE_CATEGORY_VALUE
      ? "Uncategorized"
      : (categories.find((c) => c.id === watchedCategoryId)?.name ??
        "Uncategorized");

  const directTotal = detail?.directStepsTotal ?? 0;
  const directDone = detail?.directStepsDone ?? 0;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 border-l border-border/60 bg-popover/95 p-0 backdrop-blur-xl sm:max-w-md"
      >
        <SheetHeader className="border-b border-border/50 px-5 py-4 pr-12">
          <div className="flex items-center gap-2">
            <SheetTitle className="truncate">Edit quest</SheetTitle>
            {directTotal > 0 && (
              <Badge variant="secondary" className="rounded-full text-xs">
                {directDone} of {directTotal} steps done
              </Badge>
            )}
          </div>
          <SheetDescription>
            Update details, schedule, category, or organize nested steps.
          </SheetDescription>
        </SheetHeader>

        {quest && (
          <form
            id="quest-detail-form"
            onSubmit={handleSubmit}
            className="flex flex-1 flex-col gap-5 overflow-y-auto px-5 py-5"
          >
            <div className="flex flex-col gap-2">
              <Label htmlFor="quest-detail-title">Title</Label>
              <Input
                id="quest-detail-title"
                {...form.register("title")}
                aria-invalid={Boolean(form.formState.errors.title)}
                placeholder="What do you want to achieve?"
              />
              {form.formState.errors.title && (
                <p role="alert" className="text-xs text-destructive">
                  {form.formState.errors.title.message}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="quest-detail-description">Notes</Label>
              <Textarea
                id="quest-detail-description"
                rows={4}
                {...form.register("description")}
                aria-invalid={Boolean(form.formState.errors.description)}
                placeholder="Optional context, links, or why this matters..."
                className="resize-y"
              />
              {form.formState.errors.description && (
                <p role="alert" className="text-xs text-destructive">
                  {form.formState.errors.description.message}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="quest-detail-type">Type</Label>
                <Select
                  value={watchedType}
                  onValueChange={(value) => {
                    if (
                      value === "ONCE" ||
                      value === "GROWTH" ||
                      value === "REPEAT"
                    ) {
                      form.setValue("type", value, { shouldDirty: true });
                    }
                  }}
                >
                  <SelectTrigger id="quest-detail-type">
                    <SelectValue>
                      {watchedType === "ONCE"
                        ? "Once"
                        : watchedType === "GROWTH"
                          ? "Growth"
                          : "Repeat"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ONCE">Once</SelectItem>
                    <SelectItem value="GROWTH">Growth</SelectItem>
                    <SelectItem value="REPEAT">Repeat</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="quest-detail-status">Status</Label>
                <Select
                  value={watchedStatus}
                  onValueChange={(value) => {
                    if (
                      value === "ACTIVE" ||
                      value === "PAUSED" ||
                      value === "DONE"
                    ) {
                      form.setValue("status", value, { shouldDirty: true });
                    }
                  }}
                >
                  <SelectTrigger id="quest-detail-status">
                    <SelectValue>
                      {watchedStatus === "ACTIVE"
                        ? "Active"
                        : watchedStatus === "PAUSED"
                          ? "Paused"
                          : "Done"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ACTIVE">Active</SelectItem>
                    <SelectItem value="PAUSED">Paused</SelectItem>
                    <SelectItem value="DONE">Done</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <AnimatePresence initial={false}>
              {watchedType === "REPEAT" && (
                <motion.div
                  key="repeat-fields"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <div className="grid grid-cols-1 gap-4 rounded-xl border border-border/60 bg-muted/35 p-3.5 sm:grid-cols-2">
                    <div className="flex flex-col gap-2">
                      <Label
                        htmlFor="quest-detail-times-per-week"
                        className="flex items-center gap-1.5 text-xs"
                      >
                        <RepeatIcon
                          className="size-3.5 text-muted-foreground"
                          aria-hidden="true"
                        />
                        Times per week
                      </Label>
                      <Input
                        id="quest-detail-times-per-week"
                        type="number"
                        min={1}
                        max={7}
                        step={1}
                        {...form.register("timesPerWeek")}
                        aria-invalid={Boolean(
                          form.formState.errors.timesPerWeek,
                        )}
                      />
                      {form.formState.errors.timesPerWeek && (
                        <p role="alert" className="text-xs text-destructive">
                          {form.formState.errors.timesPerWeek.message}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col gap-2">
                      <Label
                        htmlFor="quest-detail-reminder-time"
                        className="flex items-center gap-1.5 text-xs"
                      >
                        <ClockIcon
                          className="size-3.5 text-muted-foreground"
                          aria-hidden="true"
                        />
                        Reminder (HH:mm)
                      </Label>
                      <Input
                        id="quest-detail-reminder-time"
                        type="time"
                        {...form.register("reminderTime")}
                        aria-invalid={Boolean(
                          form.formState.errors.reminderTime,
                        )}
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

            <AnimatePresence initial={false}>
              {watchedStatus === "DONE" && (
                <motion.div
                  key="done-on-field"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <div className="flex flex-col gap-2 rounded-xl border border-success/35 bg-success/[0.06] p-3.5">
                    <Label
                      htmlFor="quest-detail-done-on"
                      className="flex items-center gap-1.5 text-xs"
                    >
                      <CalendarIcon
                        className="size-3.5 text-success"
                        aria-hidden="true"
                      />
                      Completed date
                    </Label>
                    <Input
                      id="quest-detail-done-on"
                      type="date"
                      {...form.register("doneOn")}
                      aria-invalid={Boolean(form.formState.errors.doneOn)}
                    />
                    <p className="text-xs text-muted-foreground">
                      Leave blank to use today in your timezone.
                    </p>
                    {form.formState.errors.doneOn && (
                      <p role="alert" className="text-xs text-destructive">
                        {form.formState.errors.doneOn.message}
                      </p>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="flex flex-col gap-2">
              <Label htmlFor="quest-detail-category">Category</Label>
              <Select
                value={watchedCategoryId}
                onValueChange={(value) => {
                  if (typeof value === "string") {
                    form.setValue("categoryId", value, { shouldDirty: true });
                  }
                }}
              >
                <SelectTrigger id="quest-detail-category">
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

            <Separator />

            <div className="flex flex-col gap-2">
              <p className="text-xs font-medium text-muted-foreground">
                Quick actions
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5 rounded-full"
                  onClick={() => {
                    onOpenChange(false);
                    onAddStep(quest.id);
                  }}
                >
                  <PlusIcon className="size-3.5" aria-hidden="true" />
                  Add step
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5 rounded-full"
                  onClick={() => {
                    onOpenChange(false);
                    onMove(quest);
                  }}
                >
                  <ArrowRightLeftIcon className="size-3.5" aria-hidden="true" />
                  Move
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="gap-1.5 rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => {
                    onOpenChange(false);
                    onDelete(quest);
                  }}
                >
                  <Trash2Icon className="size-3.5" aria-hidden="true" />
                  Delete
                </Button>
              </div>
            </div>
          </form>
        )}

        <SheetFooter className="flex-row items-center justify-end gap-2 border-t border-border/50 px-5 py-3.5">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="quest-detail-form"
            disabled={isPending}
            className="gap-1.5 rounded-full px-5"
          >
            {isPending && (
              <Loader2Icon
                className="size-3.5 animate-spin"
                aria-hidden="true"
              />
            )}
            Save changes
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

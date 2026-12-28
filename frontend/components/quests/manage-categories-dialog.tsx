"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CheckIcon,
  Loader2Icon,
  PencilIcon,
  PlusIcon,
  TagIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { cn } from "cn";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import {
  useCreateCategory,
  useDeleteCategory,
  useUpdateCategory,
} from "@/hooks/categories/use-categories";
import {
  CATEGORY_SWATCHES,
  hexColorSchema,
  type CategoryDto,
} from "@/types/quest.types";

interface ManageCategoriesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: CategoryDto[];
}

export function ManageCategoriesDialog({
  open,
  onOpenChange,
  categories,
}: ManageCategoriesDialogProps) {
  const { mutate: createCategory, isPending: isCreating } = useCreateCategory();
  const { mutate: updateCategory, isPending: isUpdating } = useUpdateCategory();
  const { mutate: deleteCategory, isPending: isDeleting } = useDeleteCategory();

  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState<string>(CATEGORY_SWATCHES[0]);
  const [createError, setCreateError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState<string>(CATEGORY_SWATCHES[0]);
  const [editError, setEditError] = useState<string | null>(null);

  const [pendingDelete, setPendingDelete] = useState<CategoryDto | null>(null);

  const handleCreate = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setCreateError("Category name is required.");
      return;
    }
    if (trimmed.length > 40) {
      setCreateError("Name must be 40 characters or fewer.");
      return;
    }
    const colorCheck = hexColorSchema.safeParse(newColor);
    if (!colorCheck.success) {
      setCreateError("Use a valid #RRGGBB hex color.");
      return;
    }
    setCreateError(null);

    createCategory(
      { name: trimmed, color: colorCheck.data },
      {
        onSuccess: () => {
          setNewName("");
          const nextIndex = (categories.length + 1) % CATEGORY_SWATCHES.length;
          setNewColor(CATEGORY_SWATCHES[nextIndex]);
          toast.add({ title: "Category added", type: "success" });
        },
        onError: (error: Error) => {
          setCreateError(error.message || "Could not add category.");
        },
      },
    );
  };

  const startEditing = (category: CategoryDto) => {
    setEditingId(category.id);
    setEditName(category.name);
    setEditColor(category.color);
    setEditError(null);
  };

  const handleSaveEdit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingId) {
      return;
    }
    const trimmed = editName.trim();
    if (!trimmed) {
      setEditError("Category name is required.");
      return;
    }
    if (trimmed.length > 40) {
      setEditError("Name must be 40 characters or fewer.");
      return;
    }
    const colorCheck = hexColorSchema.safeParse(editColor);
    if (!colorCheck.success) {
      setEditError("Use a valid #RRGGBB hex color.");
      return;
    }
    setEditError(null);

    updateCategory(
      {
        id: editingId,
        payload: { name: trimmed, color: colorCheck.data },
      },
      {
        onSuccess: () => {
          setEditingId(null);
          toast.add({ title: "Category updated", type: "success" });
        },
        onError: (error: Error) => {
          setEditError(error.message || "Could not update category.");
        },
      },
    );
  };

  const handleDelete = (category: CategoryDto) => {
    deleteCategory(category.id, {
      onSuccess: () => {
        if (editingId === category.id) {
          setEditingId(null);
        }
        toast.add({ title: "Category deleted", type: "success" });
      },
      onError: (error: Error) => {
        toast.add({
          title: error.message || "Could not delete category.",
          type: "error",
        });
      },
    });
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <TagIcon className="size-4 text-primary" aria-hidden="true" />
              Manage categories
            </DialogTitle>
            <DialogDescription>
              Organize your Quests with custom labels and colors. Deleting a
              category keeps its Quests as Uncategorized.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleCreate}
            className="flex flex-col gap-3 rounded-xl border border-border/60 bg-muted/35 p-3.5"
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="new-category-name" className="text-xs">
                New category
              </Label>
              <div className="flex items-center gap-2">
                <Input
                  id="new-category-name"
                  value={newName}
                  onChange={(event) => {
                    setNewName(event.target.value);
                    if (createError) setCreateError(null);
                  }}
                  placeholder="e.g. Side projects"
                  disabled={isCreating}
                  maxLength={40}
                  className="h-9"
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={isCreating}
                  className="h-9 shrink-0 gap-1 rounded-full px-4"
                >
                  {isCreating ? (
                    <Loader2Icon
                      className="size-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <PlusIcon className="size-3.5" aria-hidden="true" />
                  )}
                  Add
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5" role="group" aria-label="Color presets">
                {CATEGORY_SWATCHES.map((swatch) => {
                  const selected = newColor.toUpperCase() === swatch;
                  return (
                    <button
                      key={swatch}
                      type="button"
                      aria-label={`Select color ${swatch}`}
                      aria-pressed={selected}
                      onClick={() => setNewColor(swatch)}
                      className={cn(
                        "flex size-6 items-center justify-center rounded-full transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        selected && "ring-2 ring-foreground/60 ring-offset-2 ring-offset-background",
                      )}
                      style={{ backgroundColor: swatch }}
                    >
                      {selected && (
                        <CheckIcon
                          className="size-3 text-white drop-shadow"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
              <Input
                value={newColor}
                onChange={(event) => setNewColor(event.target.value)}
                aria-label="Custom hex color"
                placeholder="#6366F1"
                className="h-7 w-24 font-mono text-xs"
                maxLength={7}
              />
            </div>

            {createError && (
              <p role="alert" className="text-xs text-destructive">
                {createError}
              </p>
            )}
          </form>

          <div className="max-h-72 overflow-y-auto pr-1">
            {categories.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No categories yet. Add one above to group your Quests.
              </p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                <AnimatePresence initial={false}>
                  {categories.map((category) => {
                    const isEditing = editingId === category.id;

                    return (
                      <motion.li
                        key={category.id}
                        layout
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, x: -12, height: 0 }}
                        transition={{
                          duration: 0.2,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className="rounded-xl border border-border/50 bg-background/60 px-3 py-2"
                      >
                        {isEditing ? (
                          <form
                            onSubmit={handleSaveEdit}
                            className="flex flex-col gap-2.5"
                          >
                            <div className="flex items-center gap-2">
                              <Input
                                value={editName}
                                onChange={(event) => {
                                  setEditName(event.target.value);
                                  if (editError) setEditError(null);
                                }}
                                aria-label="Edit category name"
                                maxLength={40}
                                className="h-8"
                                autoFocus
                              />
                              <Button
                                type="submit"
                                size="icon-sm"
                                disabled={isUpdating}
                                aria-label="Save category"
                              >
                                {isUpdating ? (
                                  <Loader2Icon
                                    className="size-3.5 animate-spin"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <CheckIcon
                                    className="size-3.5"
                                    aria-hidden="true"
                                  />
                                )}
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => setEditingId(null)}
                                aria-label="Cancel edit"
                              >
                                <XIcon
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                              </Button>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {CATEGORY_SWATCHES.map((swatch) => {
                                const selected =
                                  editColor.toUpperCase() === swatch;
                                return (
                                  <button
                                    key={swatch}
                                    type="button"
                                    aria-label={`Select color ${swatch}`}
                                    aria-pressed={selected}
                                    onClick={() => setEditColor(swatch)}
                                    className={cn(
                                      "flex size-5 items-center justify-center rounded-full transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                      selected &&
                                        "ring-2 ring-foreground/60 ring-offset-1 ring-offset-background",
                                    )}
                                    style={{ backgroundColor: swatch }}
                                  >
                                    {selected && (
                                      <CheckIcon
                                        className="size-2.5 text-white drop-shadow"
                                        aria-hidden="true"
                                      />
                                    )}
                                  </button>
                                );
                              })}
                              <Input
                                value={editColor}
                                onChange={(event) =>
                                  setEditColor(event.target.value)
                                }
                                aria-label="Edit custom hex color"
                                className="ml-1 h-7 w-24 font-mono text-xs"
                                maxLength={7}
                              />
                            </div>
                            {editError && (
                              <p role="alert" className="text-xs text-destructive">
                                {editError}
                              </p>
                            )}
                          </form>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex min-w-0 items-center gap-2.5">
                              <span
                                className="size-3 shrink-0 rounded-full ring-1 ring-black/10"
                                style={{ backgroundColor: category.color }}
                                aria-hidden="true"
                              />
                              <span className="truncate text-sm font-medium text-foreground">
                                {category.name}
                              </span>
                            </span>
                            <div className="flex shrink-0 items-center gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Edit ${category.name}`}
                                onClick={() => startEditing(category)}
                              >
                                <PencilIcon
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Delete ${category.name}`}
                                disabled={isDeleting}
                                onClick={() => setPendingDelete(category)}
                                className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                              >
                                <Trash2Icon
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                              </Button>
                            </div>
                          </div>
                        )}
                      </motion.li>
                    );
                  })}
                </AnimatePresence>
              </ul>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setPendingDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete category?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete ? (
                <>
                  <strong>{pendingDelete.name}</strong> will be removed. Any
                  Quests using it will stay intact and become Uncategorized.
                </>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (pendingDelete) {
                  handleDelete(pendingDelete);
                  setPendingDelete(null);
                }
              }}
            >
              Delete category
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

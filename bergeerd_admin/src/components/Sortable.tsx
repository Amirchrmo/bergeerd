import type { ReactNode } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from "@dnd-kit/core";
import { restrictToParentElement, restrictToVerticalAxis } from "@dnd-kit/modifiers";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { toPersianDigits } from "../lib/text";

/**
 * A vertical list whose rows are put in order by dragging their handle: with a
 * mouse, a finger, or the keyboard (space, arrows, space).
 */
export function SortableList({
  ids,
  onReorder,
  children,
}: {
  ids: string[];
  onReorder: (ids: string[]) => void;
  /** One <SortableRow> per id, in the same order. */
  children: ReactNode;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 3 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    onReorder(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))));
  }

  const place = (id: unknown) => toPersianDigits(ids.indexOf(String(id)) + 1);
  const announcements: Announcements = {
    onDragStart: ({ active }) => `ردیف ${place(active.id)} برداشته شد.`,
    onDragOver: ({ over }) => (over ? `جای ${place(over.id)} از ${toPersianDigits(ids.length)}` : undefined),
    onDragEnd: ({ over }) => (over ? `در جای ${place(over.id)} گذاشته شد.` : "به جای قبلی برگشت."),
    onDragCancel: () => "به جای قبلی برگشت.",
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[restrictToVerticalAxis, restrictToParentElement]}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable: "برای جابه‌جایی کلید فاصله را بزنید، با کلیدهای بالا و پایین حرکت دهید و دوباره فاصله را بزنید.",
        },
      }}
      onDragEnd={onDragEnd}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        {children}
      </SortableContext>
    </DndContext>
  );
}

/** A row of a <SortableList>; it gets its handle to place where it wants. */
export function SortableRow({
  id,
  label,
  disabled,
  className = "",
  children,
}: {
  id: string;
  /** Name of the row, for the handle's description. */
  label: string;
  disabled?: boolean;
  className?: string;
  children: (handle: ReactNode) => ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id, disabled });
  const handle = disabled ? null : (
    <button
      type="button"
      ref={setActivatorNodeRef}
      {...attributes}
      {...listeners}
      aria-label={`جابه‌جایی ${label}`}
      className="drag-handle grid w-9 shrink-0 place-items-center self-stretch rounded-lg"
    >
      <GripVertical className="h-5 w-5" />
    </button>
  );
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`relative ${isDragging ? "z-10 rounded-2xl bg-white shadow-lift ring-2 ring-brand/60" : ""} ${className}`}
    >
      {children(handle)}
    </li>
  );
}

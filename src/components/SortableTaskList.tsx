import {
  DndContext, KeyboardSensor, MouseSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { ComponentProps } from 'react'
import { byPriority } from '../lib/sort'
import type { Task } from '../lib/types'
import { TaskItem } from './TaskItem'

type ItemProps = Omit<ComponentProps<typeof TaskItem>, 'task' | 'sortable'>

interface Props extends ItemProps {
  /** Already in display order (byPosition). */
  tasks: Task[]
  onReorder: (ids: string[]) => void
  className?: string
}

/** Drag & drop list: drag a row up or down (press and hold on touch). */
export function SortableTaskList({ tasks, onReorder, className = 'space-y-1', ...item }: Props) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return
    const ids = tasks.map((t) => t.id)
    onReorder(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))))
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <ul className={className}>
          {tasks.map((t) => <SortableRow key={t.id} task={t} {...item} />)}
        </ul>
      </SortableContext>
    </DndContext>
  )
}

function SortableRow({ task, ...item }: ItemProps & { task: Task }) {
  const { setNodeRef, transform, transition, attributes, listeners, isDragging } = useSortable({ id: task.id })
  return (
    <TaskItem task={task} {...item}
      sortable={{
        ref: setNodeRef,
        style: { transform: CSS.Translate.toString(transform), transition },
        handle: { ...attributes, ...listeners, role: undefined, tabIndex: undefined },
        dragging: isDragging,
      }} />
  )
}

/** Button that re-orders a list by priority: red, yellow, green, then none. */
export function OrderButton({ tasks, onReorder, color }: {
  tasks: Task[]; onReorder: (ids: string[]) => void; color?: string
}) {
  if (tasks.length < 2) return null
  return (
    <button type="button" title="Order by priority (red → yellow → green)"
      onClick={(e) => { e.stopPropagation(); onReorder([...tasks].sort(byPriority).map((t) => t.id)) }}
      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[0.6875rem] font-semibold uppercase tracking-wide transition ${color ? 'hover:bg-black/15' : 'text-muted hover:bg-hover hover:text-ink'}`}
      style={color ? { color } : undefined}>
      <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
        <circle cx="3" cy="4" r="2" fill="#ef4444" /><circle cx="3" cy="8.5" r="2" fill="#eab308" /><circle cx="3" cy="13" r="2" fill="#22c55e" />
        <path d="M8 4h6M8 8.5h4.5M8 13h3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      Order
    </button>
  )
}

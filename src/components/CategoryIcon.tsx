import type { Category } from "../lib/types";

const PATHS: Record<Category, string> = {
  Food: "M7 3v7a2 2 0 0 0 4 0V3M9 12v9M17 3c-2 1-3 4-3 7 0 2 1 3 3 3zM17 13v8",
  Travel: "M4 16V11l2-5h12l2 5v5zM4 11h16M7 16v3M17 16v3M7.5 13.5h.01M16.5 13.5h.01",
  Stay: "M3 19V6M3 15h18v4M21 15v-2a4 4 0 0 0-4-4h-6v6M7 11.5h.01",
  Shopping: "M5 8h14l1 13H4zM9 8V7a3 3 0 0 1 6 0v1",
  Fun: "M4 7h16v4a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4zM14 7v2M14 12v2M14 16v2",
  Other: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
};

export const CategoryIcon = ({ name }: { name: Category }) => (
  <svg className={`cat c-${name}`} viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
);

import { DropdownSelect } from '../../../shared/components/dropdown-select';
import { Car, Layers, X } from 'lucide-react';
import {
  CAR_MODELS,
  DEFAULT_CAR_MODEL,
  DEFAULT_PART_CATEGORY,
  PART_CATEGORIES,
} from '../utils/part-filters';

interface PartVehicleCategoryFiltersProps {
  selectedModel: string;
  onModelChange: (model: string) => void;
  selectedCategory: string;
  onCategoryChange: (category: string) => void;
  onReset?: () => void;
}

export function PartVehicleCategoryFilters({
  selectedModel,
  onModelChange,
  selectedCategory,
  onCategoryChange,
  onReset,
}: PartVehicleCategoryFiltersProps) {
  const hasActiveFilter =
    selectedModel !== DEFAULT_CAR_MODEL || selectedCategory !== DEFAULT_PART_CATEGORY;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative flex items-center">
        <Car size={14} className="pointer-events-none absolute left-3 text-muted" />
        <DropdownSelect
          aria-label="Lọc theo dòng xe"
          value={selectedModel}
          onChange={(e) => onModelChange(e.target.value)}
          className="h-10 rounded-full border border-line bg-white pr-4 pl-8 text-[12px] font-semibold text-ink focus:border-ink focus:outline-none"
        >
          {CAR_MODELS.map((model) => (
            <option key={model} value={model}>
              {model === DEFAULT_CAR_MODEL ? 'Tất cả dòng xe' : `Xe ${model}`}
            </option>
          ))}
        </DropdownSelect>
      </div>

      <div className="relative flex items-center">
        <Layers size={14} className="pointer-events-none absolute left-3 text-muted" />
        <DropdownSelect
          aria-label="Lọc theo dòng sản phẩm"
          value={selectedCategory}
          onChange={(e) => onCategoryChange(e.target.value)}
          className="h-10 rounded-full border border-line bg-white pr-4 pl-8 text-[12px] font-semibold text-ink focus:border-ink focus:outline-none"
        >
          {PART_CATEGORIES.map((category) => (
            <option key={category.label} value={category.label}>
              {category.label}
            </option>
          ))}
        </DropdownSelect>
      </div>

      {hasActiveFilter && onReset ? (
        <button
          type="button"
          onClick={onReset}
          className="inline-flex h-10 items-center gap-1 rounded-full border border-line bg-mist/70 px-3 text-[11.5px] font-semibold text-muted transition-colors hover:bg-mist hover:text-ink"
        >
          <X size={13} /> Bỏ lọc xe / nhóm SP
        </button>
      ) : null}
    </div>
  );
}

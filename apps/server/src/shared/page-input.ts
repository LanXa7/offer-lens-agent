import { type, type Type } from "arktype"

const maxPageSize = 100

export class PageInput<TFilters> {
  constructor(
    readonly pageIndex: number,
    readonly pageSize: number,
    readonly filters: TFilters,
  ) {}
}

export function normalizePageInput(pageIndex: number, pageSize: number) {
  return {
    pageIndex: Math.max(0, Math.floor(pageIndex)),
    pageSize: Math.max(1, Math.min(maxPageSize, Math.floor(pageSize))),
  }
}

export function pageInputSchema<TFilters extends Type>(filters: TFilters) {
  const schema = type.raw({
    pageIndex: "number",
    pageSize: "number",
    filters,
  }) as Type<{
    pageIndex: number
    pageSize: number
    filters: TFilters["infer"]
  }>

  return schema
    .narrow((input) => isValidPageInput(input))
    .pipe((input) => new PageInput(input.pageIndex, input.pageSize, input.filters))
}

export function isValidPageInput(input: Pick<PageInput<unknown>, "pageIndex" | "pageSize">) {
  return (
    Number.isInteger(input.pageIndex) &&
    input.pageIndex >= 0 &&
    Number.isInteger(input.pageSize) &&
    input.pageSize >= 1 &&
    input.pageSize <= maxPageSize
  )
}

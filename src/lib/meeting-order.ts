/**
 * 리더모임 상세의 순서(기도회·말씀·해설·광고)를 한 화면씩 넘겨 보는 페이저의 순수 로직.
 * 주소는 `?order=2`처럼 1부터 시작하는 순서 번호를 쓴다.
 */

export const MEETING_ORDER_PARAM = "order";

type OrderParam = string | string[] | undefined;

/** `?order=` 값을 0부터 시작하는 인덱스로 바꾼다. 잘못된 값은 첫 순서로 돌린다. */
export function parseOrderParam(value: OrderParam, count: number): number {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !/^\d+$/.test(raw)) return 0;
  const order = Number(raw);
  if (order < 1 || order > count) return 0;
  return order - 1;
}

/** 인덱스를 주소에 쓰는 순서 번호로 바꾼다. */
export function orderParamValue(index: number): string {
  return String(index + 1);
}

export function clampIndex(index: number, count: number): number {
  if (count <= 0) return 0;
  return Math.min(Math.max(index, 0), count - 1);
}

/** 가로 스크롤 위치에서 지금 보이는 순서를 구한다. */
export function indexFromScroll(scrollLeft: number, width: number, count: number): number {
  if (width <= 0) return 0;
  return clampIndex(Math.round(scrollLeft / width), count);
}

/** 키보드로 옮길 인덱스. 관계없는 키면 null. Home/End는 탭에 포커스가 있을 때만 쓴다. */
export function nextIndexFromKey(
  key: string,
  index: number,
  count: number,
  options: { onTab: boolean },
): number | null {
  if (key === "ArrowLeft") return clampIndex(index - 1, count);
  if (key === "ArrowRight") return clampIndex(index + 1, count);
  if (options.onTab && key === "Home") return 0;
  if (options.onTab && key === "End") return clampIndex(count - 1, count);
  return null;
}

export type KeyTargetLike = {
  tagName?: string;
  isContentEditable?: boolean;
  closest?: (selector: string) => unknown;
} | null;

const TYPING_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);
const TYPING_SELECTOR =
  '[contenteditable="true"], [role="dialog"], [role="listbox"], [role="combobox"], [role="menu"], [role="textbox"]';

/** 입력 중이거나 다이얼로그·목록 안이면 ←/→ 를 페이저가 가로채지 않는다. */
export function shouldIgnoreOrderKey(target: KeyTargetLike): boolean {
  if (!target) return false;
  if (target.tagName && TYPING_TAGS.has(target.tagName.toUpperCase())) return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest?.(TYPING_SELECTOR));
}

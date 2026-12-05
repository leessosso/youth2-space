"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui";
import {
  MEETING_ORDER_PARAM,
  clampIndex,
  indexFromScroll,
  nextIndexFromKey,
  orderParamValue,
  shouldIgnoreOrderKey,
} from "@/lib/meeting-order";

export type MeetingOrderPanel = {
  label: string;
  content: React.ReactNode;
};

/** 스크롤이 목표 위치에 닿았다고 보는 오차(px). */
const SETTLE_PX = 2;
/** 탭을 눌러 이동할 때 스크롤 이벤트로 현재 순서가 흔들리지 않게 잠그는 최대 시간(ms). */
const PROGRAMMATIC_LOCK_MS = 800;

function replaceOrderInUrl(index: number) {
  const url = new URL(window.location.href);
  url.searchParams.set(MEETING_ORDER_PARAM, orderParamValue(index));
  window.history.replaceState(window.history.state, "", url);
}

/**
 * 리더모임 순서를 한 화면씩 좌우로 넘겨 보는 페이저.
 * - CSS scroll-snap 이라 손가락 스와이프는 브라우저가 처리하고 순서마다 딱 멈춘다.
 * - 패널 안은 세로 스크롤. 가로/세로 방향 잠금은 브라우저 기본 동작을 따른다.
 * - 보이지 않는 패널은 inert 로 막아 탭 이동·스크린리더가 들어가지 않게 한다.
 */
export function MeetingOrderPager({
  panels,
  initialIndex = 0,
}: {
  panels: MeetingOrderPanel[];
  initialIndex?: number;
}) {
  const count = panels.length;
  const baseId = useId();
  const startIndex = clampIndex(initialIndex, count);
  const [active, setActive] = useState(startIndex);
  const activeRef = useRef(startIndex);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const lockRef = useRef<{ target: number; timer: number } | null>(null);

  const commit = useCallback((next: number) => {
    if (next === activeRef.current) return;
    activeRef.current = next;
    setActive(next);
    replaceOrderInUrl(next);
  }, []);

  const releaseLock = useCallback(() => {
    if (lockRef.current) {
      window.clearTimeout(lockRef.current.timer);
      lockRef.current = null;
    }
  }, []);

  const goTo = useCallback(
    (index: number) => {
      const scroller = scrollerRef.current;
      const next = clampIndex(index, count);
      if (!scroller) return;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      releaseLock();
      lockRef.current = {
        target: next,
        timer: window.setTimeout(() => {
          lockRef.current = null;
        }, PROGRAMMATIC_LOCK_MS),
      };
      scroller.scrollTo({ left: next * scroller.clientWidth, behavior: reduce ? "auto" : "smooth" });
      commit(next);
    },
    [commit, count, releaseLock],
  );

  // 주소의 ?order= 로 열었을 때 그 순서 위치에서 시작한다.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (scroller) scroller.scrollLeft = startIndex * scroller.clientWidth;
  }, [startIndex]);

  // 화면 폭이 바뀌면(회전 등) 현재 순서에 다시 맞춘다.
  useEffect(() => {
    function realign() {
      const scroller = scrollerRef.current;
      if (scroller) scroller.scrollLeft = activeRef.current * scroller.clientWidth;
    }
    window.addEventListener("resize", realign);
    return () => window.removeEventListener("resize", realign);
  }, []);

  useEffect(() => releaseLock, [releaseLock]);

  // 데스크톱: ←/→ 로 순서 이동. 입력·다이얼로그 안에서는 무시한다.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target as HTMLElement | null;
      if (shouldIgnoreOrderKey(target)) return;
      if (document.querySelector('[role="dialog"][data-state="open"]')) return;
      const onTab = Boolean(target?.closest?.('[role="tab"]'));
      const next = nextIndexFromKey(event.key, activeRef.current, count, { onTab });
      if (next === null) return;
      event.preventDefault();
      goTo(next);
      if (onTab) tabRefs.current[next]?.focus();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [count, goTo]);

  function onScroll() {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const lock = lockRef.current;
    if (lock) {
      if (Math.abs(scroller.scrollLeft - lock.target * scroller.clientWidth) <= SETTLE_PX) releaseLock();
      return;
    }
    commit(indexFromScroll(scroller.scrollLeft, scroller.clientWidth, count));
  }

  return (
    <section aria-label="리더모임 순서" className="space-y-3">
      <div className="flex items-center gap-2">
        <span className="hidden md:block">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            aria-label="이전 순서"
            disabled={active === 0}
            onClick={() => goTo(active - 1)}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
        </span>
        <div
          role="tablist"
          aria-label="리더모임 순서"
          aria-orientation="horizontal"
          className="grid min-w-0 flex-1 gap-1"
          style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
        >
          {panels.map((panel, index) => {
            const selected = index === active;
            return (
              <button
                key={panel.label}
                ref={(node) => {
                  tabRefs.current[index] = node;
                }}
                type="button"
                role="tab"
                id={`${baseId}-tab-${index}`}
                aria-selected={selected}
                aria-controls={`${baseId}-panel-${index}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => goTo(index)}
                className={`rounded-lg px-1 py-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
                  selected ? "bg-primary/10 font-medium text-primary" : "text-stone-700 hover:bg-muted"
                }`}
              >
                <span className="tabular-nums">{index + 1}</span> {panel.label}
              </button>
            );
          })}
        </div>
        <span className="hidden md:block">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            aria-label="다음 순서"
            disabled={active === count - 1}
            onClick={() => goTo(active + 1)}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        </span>
      </div>

      <div
        ref={scrollerRef}
        onScroll={onScroll}
        className="flex h-[max(24rem,calc(100dvh-13rem))] snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {panels.map((panel, index) => (
          <div
            key={panel.label}
            role="tabpanel"
            id={`${baseId}-panel-${index}`}
            aria-labelledby={`${baseId}-tab-${index}`}
            inert={index !== active}
            tabIndex={index === active ? 0 : -1}
            className="h-full w-full shrink-0 snap-start snap-always overflow-y-auto px-px pb-2 focus-visible:outline-none"
          >
            {panel.content}
          </div>
        ))}
      </div>
    </section>
  );
}

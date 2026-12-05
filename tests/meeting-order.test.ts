import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MeetingOrderPager } from "../src/components/meeting-order-pager";
import {
  clampIndex,
  indexFromScroll,
  nextIndexFromKey,
  orderParamValue,
  parseOrderParam,
  shouldIgnoreOrderKey,
} from "../src/lib/meeting-order";

test("?order= 는 1부터 시작하는 순서 번호이고 잘못된 값은 첫 순서다", () => {
  assert.equal(parseOrderParam("1", 4), 0);
  assert.equal(parseOrderParam("3", 4), 2);
  assert.equal(parseOrderParam("4", 4), 3);
  assert.equal(parseOrderParam("0", 4), 0);
  assert.equal(parseOrderParam("5", 4), 0);
  assert.equal(parseOrderParam("-1", 4), 0);
  assert.equal(parseOrderParam("2.5", 4), 0);
  assert.equal(parseOrderParam("abc", 4), 0);
  assert.equal(parseOrderParam("", 4), 0);
  assert.equal(parseOrderParam(undefined, 4), 0);
  assert.equal(parseOrderParam(["3", "1"], 4), 2);
  assert.equal(orderParamValue(0), "1");
  assert.equal(orderParamValue(3), "4");
});

test("스크롤 위치는 가장 가까운 순서로 맞추고 범위를 넘지 않는다", () => {
  assert.equal(indexFromScroll(0, 360, 4), 0);
  assert.equal(indexFromScroll(170, 360, 4), 0);
  assert.equal(indexFromScroll(190, 360, 4), 1);
  assert.equal(indexFromScroll(1080, 360, 4), 3);
  assert.equal(indexFromScroll(5000, 360, 4), 3);
  assert.equal(indexFromScroll(-50, 360, 4), 0);
  assert.equal(indexFromScroll(100, 0, 4), 0);
  assert.equal(clampIndex(9, 4), 3);
  assert.equal(clampIndex(-2, 4), 0);
  assert.equal(clampIndex(1, 0), 0);
});

test("←/→ 는 양 끝에서 멈추고 Home/End 는 탭에서만 쓴다", () => {
  assert.equal(nextIndexFromKey("ArrowRight", 0, 4, { onTab: false }), 1);
  assert.equal(nextIndexFromKey("ArrowRight", 3, 4, { onTab: false }), 3);
  assert.equal(nextIndexFromKey("ArrowLeft", 0, 4, { onTab: false }), 0);
  assert.equal(nextIndexFromKey("ArrowLeft", 2, 4, { onTab: false }), 1);
  assert.equal(nextIndexFromKey("Home", 2, 4, { onTab: false }), null);
  assert.equal(nextIndexFromKey("End", 2, 4, { onTab: false }), null);
  assert.equal(nextIndexFromKey("Home", 2, 4, { onTab: true }), 0);
  assert.equal(nextIndexFromKey("End", 1, 4, { onTab: true }), 3);
  assert.equal(nextIndexFromKey("ArrowDown", 1, 4, { onTab: true }), null);
  assert.equal(nextIndexFromKey("a", 1, 4, { onTab: true }), null);
});

test("입력 중이거나 다이얼로그·목록 안이면 ←/→ 를 무시한다", () => {
  assert.equal(shouldIgnoreOrderKey({ tagName: "TEXTAREA" }), true);
  assert.equal(shouldIgnoreOrderKey({ tagName: "input" }), true);
  assert.equal(shouldIgnoreOrderKey({ tagName: "SELECT" }), true);
  assert.equal(shouldIgnoreOrderKey({ tagName: "DIV", isContentEditable: true }), true);
  assert.equal(shouldIgnoreOrderKey({ tagName: "DIV", closest: () => ({}) }), true);
  assert.equal(shouldIgnoreOrderKey({ tagName: "BUTTON", closest: () => null }), false);
  assert.equal(shouldIgnoreOrderKey({ tagName: "BODY" }), false);
  assert.equal(shouldIgnoreOrderKey(null), false);
});

test("페이저는 탭·탭패널을 짝지어 그리고 보이지 않는 패널을 막는다", () => {
  const panels = ["기도회", "말씀", "해설", "광고"].map((label) => ({
    label,
    content: createElement("p", null, `${label} 내용`),
  }));
  const html = renderToStaticMarkup(createElement(MeetingOrderPager, { panels, initialIndex: 2 }));

  assert.equal((html.match(/role="tab"/g) ?? []).length, 4);
  assert.equal((html.match(/role="tabpanel"/g) ?? []).length, 4);
  assert.equal((html.match(/aria-selected="true"/g) ?? []).length, 1);
  assert.equal((html.match(/aria-selected="false"/g) ?? []).length, 3);
  // 선택된 해설 패널만 열려 있고 나머지 3개는 inert
  assert.equal((html.match(/inert=""/g) ?? []).length, 3);
  assert.match(html, /<button[^>]*role="tab"[^>]*aria-selected="true"[^>]*tabindex="0"[^>]*><span class="tabular-nums">3<\/span> 해설/);
  assert.match(html, /aria-label="이전 순서"/);
  assert.match(html, /aria-label="다음 순서"/);
  assert.match(html, /snap-x/);
  assert.match(html, /snap-mandatory/);
  for (const label of ["기도회", "말씀", "해설", "광고"]) assert.match(html, new RegExp(`${label} 내용`));
});

test("범위를 벗어난 시작 순서는 끝 순서로 맞춘다", () => {
  const panels = ["가", "나"].map((label) => ({ label, content: createElement("p", null, label) }));
  const html = renderToStaticMarkup(createElement(MeetingOrderPager, { panels, initialIndex: 9 }));
  assert.equal((html.match(/inert=""/g) ?? []).length, 1);
  assert.match(html, /aria-selected="true"[^>]*tabindex="0"[^>]*><span class="tabular-nums">2<\/span> 나/);
});

import { useState } from 'react';
import { FURNITURE, ITEM_COLORS } from '../config/furniture';
import { houseByLevel } from '../config/houses';
import { useGame } from '../state/store';
import { Btn, Confirm, Swatches } from './kit';

/** Edit Room toolbar: everything works with buttons too, so touch users never need precise drags. */
export function EditBar() {
  const edit = useGame(s => s.edit);
  const level = useGame(s => s.save.house.level);
  const viewFloor = useGame(s => s.viewFloor);
  const items = useGame(s => s.save.items);
  const g = useGame.getState();
  const [leave, setLeave] = useState(false);
  if (!edit) return null;
  const tpl = houseByLevel(level);
  const sel = edit.draft.find(p => p.uid === edit.selected);
  const def = sel ? FURNITURE[sel.itemId] : null;
  const ghost = edit.ghost;
  const color = sel ? edit.colors[sel.uid] ?? items.find(i => i.uid === sel.uid)?.color ?? null : null;
  const placed = new Set(edit.draft.map(p => p.uid));
  const stored = items.filter(i => !placed.has(i.uid)).length;

  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-[calc(64px+env(safe-area-inset-top))] z-30 flex justify-center px-3">
        <div className="pointer-events-auto rounded-full border-2 border-border bg-card/95 px-4 py-1.5 text-sm shadow-[var(--shadow-soft)]" data-testid="edit-hint" aria-live="polite">
          {ghost
            ? (ghost.verdict.ok ? <span className="text-[#3c8d50]">🟢 วางตรงนี้ได้</span> : <span className="text-[#c0485a]">🔴 {ghost.verdict.reason}</span>)
            : sel ? <>✏️ {def?.name} · ลากเพื่อย้าย หรือใช้ปุ่มด้านล่าง</> : '✏️ แตะของในห้องเพื่อเลือก'}
        </div>
      </div>
      <section aria-label="แถบจัดห้อง" data-testid="editbar"
        className="absolute inset-x-0 bottom-0 z-30 px-3 pb-[max(10px,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-2xl flex-col gap-2 rounded-[26px] border-2 border-border bg-card/95 p-3 shadow-[var(--shadow-soft)] backdrop-blur">
          {sel && def && (
            <div className="flex flex-wrap items-center gap-2" data-testid="edit-selected">
              <b className="mr-auto hidden truncate sm:block">{def.name}</b>
              <div className="flex gap-1" role="group" aria-label="เลื่อน">
                <Btn className="min-h-10 px-2.5 sm:px-3" aria-label="เลื่อนซ้าย" data-testid="nudge-left" onClick={() => g.editNudge(-1, 0)}>←</Btn>
                <Btn className="min-h-10 px-2.5 sm:px-3" aria-label="เลื่อนขึ้น" data-testid="nudge-up" onClick={() => g.editNudge(0, -1)}>↑</Btn>
                <Btn className="min-h-10 px-2.5 sm:px-3" aria-label="เลื่อนลง" data-testid="nudge-down" onClick={() => g.editNudge(0, 1)}>↓</Btn>
                <Btn className="min-h-10 px-2.5 sm:px-3" aria-label="เลื่อนขวา" data-testid="nudge-right" onClick={() => g.editNudge(1, 0)}>→</Btn>
              </div>
              <Btn className="min-h-10" data-testid="edit-rotate" aria-label="หมุน 90 องศา" onClick={() => g.editRotate()}>⟳<span className="hidden sm:inline"> หมุน 90°</span></Btn>
              <Btn className="min-h-10" data-testid="edit-store" aria-label="เก็บเข้าคลัง" onClick={() => g.editStore()}>📦<span className="hidden sm:inline"> เก็บ</span></Btn>
              {def.colorable && (
                <div className="flex w-full min-w-0 items-center gap-2">
                  <span className="shrink-0 text-sm text-soft">สี</span>
                  <Swatches colors={ITEM_COLORS} value={color} onPick={c => g.editColor(c)} label="เลือกสีของชิ้นนี้" className="no-scrollbar min-w-0 flex-nowrap overflow-x-auto p-1" />
                  <button type="button" className="shrink-0 whitespace-nowrap text-sm text-soft underline" onClick={() => g.editColor(null)} data-testid="color-reset">สีเดิม</button>
                </div>
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Btn className="min-h-10" data-testid="edit-undo" disabled={!edit.undo.length} onClick={() => g.editUndo()}>↶ ย้อน</Btn>
            <Btn className="min-h-10" data-testid="edit-add" onClick={() => g.setPanel('inventory')}>＋ คลัง ({stored})</Btn>
            {tpl.floors.length > 1 && (
              <Btn className="min-h-10" data-testid="edit-floor" onClick={() => g.setViewFloor((viewFloor + 1) % tpl.floors.length)}>ชั้น {viewFloor + 1}/{tpl.floors.length}</Btn>
            )}
            <Btn className="min-h-10" variant="ghost" data-testid="edit-revert" disabled={!edit.dirty} onClick={() => g.editRevertAll()}>คืนค่า<span className="hidden sm:inline">ทั้งหมด</span></Btn>
            <span className="flex-1" />
            <Btn className="min-h-10" variant="ghost" data-testid="edit-cancel" onClick={() => (edit.dirty ? setLeave(true) : g.finishEdit(false))}>ยกเลิก</Btn>
            <Btn className="min-h-10" variant="primary" data-testid="edit-save" onClick={() => g.finishEdit(true)}>💾 บันทึก</Btn>
          </div>
        </div>
      </section>
      {leave && (
        <Confirm title="ออกโดยไม่บันทึก?" body="การจัดห้องรอบนี้จะถูกยกเลิก ของทุกชิ้นกลับไปที่เดิม"
          okLabel="ออกโดยไม่บันทึก" okTestId="confirm-leave" onCancel={() => setLeave(false)} onOk={() => { setLeave(false); g.finishEdit(false); }} />
      )}
    </>
  );
}

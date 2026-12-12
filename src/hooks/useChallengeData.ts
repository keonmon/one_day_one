import { useCallback, useMemo, useRef, useState, type RefObject } from 'react';
import {
  completeChallenge, createChallenge, deleteChallenge, getChallengeOrder, getPrimaryChallengeId,
  listAllRecords, listChallenges, saveRecord, seedDemoData, setChallengeOrder, setChallengePlan,
  setPrimaryChallengeId, setTarget,
} from '../data/database';
import { applyRecordOutcome, localDateKey, type Challenge, type ChallengePlan, type DayRecord } from '../domain/challenge';
import type { ReminderDraft } from '../components/ChallengeForms';

function sortChallenges(challenges: Challenge[], order: number[], primary: number | null) {
  const rank = new Map(order.map((id, index) => [id, index]));
  return [...challenges].sort((a, b) => {
    if (a.id === primary || b.id === primary) return Number(b.id === primary) - Number(a.id === primary);
    return (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity) || a.id - b.id;
  });
}

export function useChallengeData(setNotice: (message: string) => void, goalLock: RefObject<boolean>) {
  const [items, setItems] = useState<Challenge[]>([]);
  const [records, setRecords] = useState<Record<number, DayRecord[]>>({});
  const [primaryId, setPrimaryId] = useState<number | null>(null);
  const [orderBusy, setOrderBusy] = useState(false);
  const orderLock = useRef(false);
  const activeItems = useMemo(() => items.filter(item => item.status === 'active'), [items]);
  const completedItems = useMemo(() => items.filter(item => item.status === 'completed'), [items]);

  const load = useCallback(async (preferred?: number) => {
    const [challenges, allRecords, savedPrimary, order] = await Promise.all([
      listChallenges(), listAllRecords(), getPrimaryChallengeId(), getChallengeOrder(),
    ]);
    const ordered = sortChallenges(challenges, order, null);
    const primary = ordered.find(item => item.id === savedPrimary && item.status === 'active')
      ?? ordered.find(item => item.status === 'active');
    const nextPrimary = primary?.id ?? null;
    const next = primary ? [primary, ...ordered.filter(item => item.id !== primary.id)] : ordered;
    const selected = next.find(item => item.id === preferred) ?? next[0];
    if (savedPrimary !== nextPrimary) {
      try { await setPrimaryChallengeId(nextPrimary, next.map(item => item.id)); }
      catch { setNotice('변경된 대표 챌린지를 저장하지 못했어요.'); }
    }
    setItems(next);
    setRecords(allRecords);
    setPrimaryId(nextPrimary);
    return selected;
  }, [setNotice]);

  const makePrimary = useCallback(async (id: number) => {
    if (orderLock.current || goalLock.current || !items.some(item => item.id === id && item.status === 'active')) return;
    orderLock.current = true;
    try {
      const next = sortChallenges(items, items.map(item => item.id), id);
      if (!await setPrimaryChallengeId(id, next.map(item => item.id))) return;
      setPrimaryId(id);
      setItems(next);
    } catch { setNotice('대표 챌린지를 저장하지 못했어요.'); }
    finally { orderLock.current = false; }
  }, [goalLock, items, setNotice]);
  async function moveChallenge(id: number, step: number) {
    const challenge = items.find(item => item.id === id);
    if (orderLock.current || !challenge || id === primaryId) return;
    const group = (challenge.status === 'active' ? activeItems : completedItems).slice();
    const from = group.findIndex(item => item.id === id);
    const to = from + step;
    if (to < 0 || to >= group.length || group[to].id === primaryId) return;
    orderLock.current = true;
    setOrderBusy(true);
    group.splice(from, 1);
    group.splice(to, 0, challenge);
    let index = 0;
    const next = items.map(item => item.status === challenge.status ? group[index++] : item);
    setItems(next);
    try { await setChallengeOrder(next.map(item => item.id)); }
    catch {
      setItems(current => sortChallenges(current, items.map(item => item.id), primaryId));
      setNotice('순서를 저장하지 못했어요. 이전 순서로 돌려놓았어요.');
    }
    finally { orderLock.current = false; setOrderBusy(false); }
  }

  async function saveDay(id: number, date: string, outcome: DayRecord['outcome'] | null) {
    await saveRecord(id, date, outcome);
    const updated = applyRecordOutcome(records[id] ?? [], date, outcome);
    setRecords(current => ({ ...current, [id]: updated }));
    return updated;
  }

  async function addChallenge(title: string, category: string, drafts: ReminderDraft[], plan?: ChallengePlan, finishOnboarding = false) {
    if (items.some(item => item.title.trim().toLowerCase() === title.toLowerCase())) {
      throw new Error('이미 사용 중인 챌린지 이름이에요.');
    }
    return createChallenge(title, category, localDateKey(), drafts, plan, finishOnboarding);
  }

  async function updatePlan(id: number, plan?: ChallengePlan) {
    await setChallengePlan(id, plan);
    setItems(current => current.map(item => item.id === id ? { ...item, plan } : item));
  }

  async function saveGoal(id: number, target?: 60 | 90) {
    if (target) await setTarget(id, target);
    else await completeChallenge(id);
  }

  return {
    items, records, primaryId, activeItems, completedItems, orderBusy, load, makePrimary, moveChallenge,
    saveDay, addChallenge, updatePlan, saveGoal, deleteChallenge, seedDemoData,
  };
}

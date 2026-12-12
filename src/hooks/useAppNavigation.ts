import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, PanResponder, Platform } from 'react-native';
import type { Challenge, DashboardPeriod } from '../domain/challenge';
import type { OnboardingPlan } from '../content/onboarding';
import type { DashboardStatus } from '../components/OverviewDashboard';
import type { PagerHandle } from '../components/Pager';

type Screen = { type: 'calendar' | 'dashboard' }
  | { type: 'create'; plan?: OnboardingPlan; finishOnboarding: boolean }
  | { type: 'detail'; id: number; fromDashboard: boolean };
const CALENDAR: Screen = { type: 'calendar' };

export function useAppNavigation({ items, activeItems, completedItems, width, resumeOnboarding, onOpenSettings }: {
  items: Challenge[]; activeItems: Challenge[]; completedItems: Challenge[]; width: number;
  resumeOnboarding?: OnboardingPlan; onOpenSettings: () => void;
}) {
  const [screen, setScreen] = useState<Screen>(CALENDAR);
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsedMenuSections, setCollapsedMenuSections] = useState({ active: false, completed: true });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [previewOnboarding, setPreviewOnboarding] = useState(false);
  const [period, setPeriod] = useState<DashboardPeriod>('all');
  const [dashboardStatus, setDashboardStatus] = useState<DashboardStatus>('all');
  const [dashboardCalendar, setDashboardCalendar] = useState(false);
  const [calendarStatus, setCalendarStatus] = useState<Challenge['status']>('active');
  const [calendarEditing, setCalendarEditing] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const navigation = useRef(false);
  const pager = useRef<PagerHandle>(null);
  const translate = useRef(new Animated.Value(0)).current;

  const fromDashboard = screen.type === 'detail' && screen.fromDashboard;
  const calendarItems = calendarStatus === 'active' ? activeItems : completedItems;
  const selectedIndex = Math.max(0, calendarItems.findIndex(item => item.id === selectedId));
  const calendarSelectedId = calendarItems[selectedIndex]?.id ?? null;
  const calendarHidden = screen.type !== 'calendar' || settingsOpen;
  const dashboardHidden = screen.type !== 'dashboard' || settingsOpen;

  const returnToCalendar = useCallback(() => {
    if (navigation.current) return;
    navigation.current = true;
    Animated.timing(translate, { toValue: width, duration: 150, useNativeDriver: Platform.OS !== 'web' })
      .start(({ finished }) => {
        navigation.current = false;
        if (finished) setScreen(CALENDAR);
      });
  }, [translate, width]);

  const goBack = useCallback(() => {
    if (fromDashboard || (screen.type === 'calendar' && dashboardCalendar)) {
      translate.setValue(0);
      setDashboardCalendar(false);
      setScreen({ type: 'dashboard' });
    } else returnToCalendar();
  }, [fromDashboard, screen.type, dashboardCalendar, translate, returnToCalendar]);

  const closeGesture = PanResponder.create({
    onMoveShouldSetPanResponder: (_, state) =>
      !fromDashboard && !navigation.current && state.x0 < 28 && state.dx > 10 && state.dx > Math.abs(state.dy) * 1.5,
    onPanResponderMove: (_, state) => translate.setValue(Math.max(0, Math.min(width, state.dx))),
    onPanResponderRelease: (_, state) => {
      if (state.dx > width * 0.22 || state.vx > 0.55) returnToCalendar();
      else Animated.spring(translate, { toValue: 0, useNativeDriver: Platform.OS !== 'web' }).start();
    },
    onPanResponderTerminate: () => Animated.spring(translate, { toValue: 0, useNativeDriver: Platform.OS !== 'web' }).start(),
  });

  useEffect(() => {
    if (screen.type !== 'calendar' || menuOpen || settingsOpen) setCalendarEditing(false);
  }, [screen.type, menuOpen, settingsOpen]);

  useEffect(() => {
    if (calendarEditing) {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        setCalendarEditing(false);
        return true;
      });
      return () => subscription.remove();
    }
    if (screen.type === 'calendar' && !settingsOpen && !previewOnboarding && !dashboardCalendar) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (previewOnboarding) setPreviewOnboarding(false);
      else if (settingsOpen) setSettingsOpen(false);
      else goBack();
      return true;
    });
    return () => subscription.remove();
  }, [screen.type, goBack, settingsOpen, previewOnboarding, calendarEditing, dashboardCalendar]);

  const openDetails = useCallback((id: number, fromDashboard = false) => {
    translate.setValue(0);
    setScreen({ type: 'detail', id, fromDashboard });
  }, [translate]);
  const showCreate = (plan?: OnboardingPlan, finishOnboarding = false) => {
    translate.setValue(0);
    setSettingsOpen(false);
    setDashboardCalendar(false);
    setScreen({ type: 'create', plan, finishOnboarding });
  };
  const openCreate = () => resumeOnboarding ? showCreate(resumeOnboarding, true) : showCreate();
  const openOverview = () => {
    translate.setValue(0);
    setSettingsOpen(false);
    setDashboardCalendar(false);
    setScreen({ type: 'dashboard' });
  };
  const openChallengeCalendar = (id: number, keepDashboardBack = screen.type === 'calendar' && dashboardCalendar) => {
    const challenge = items.find(item => item.id === id);
    if (!challenge) return;
    setMenuOpen(false);
    setSettingsOpen(false);
    setDashboardCalendar(keepDashboardBack);
    if (challenge.status === calendarStatus) {
      pager.current?.goTo(calendarItems.findIndex(item => item.id === id), false);
    } else {
      setCalendarEditing(false);
      setCalendarStatus(challenge.status);
    }
    setSelectedId(id);
    setScreen(CALENDAR);
  };
  const switchCalendarTab = (status: Challenge['status']) => {
    if (status === calendarStatus) return;
    setCalendarEditing(false);
    setCalendarStatus(status);
    setSelectedId((status === 'active' ? activeItems : completedItems)[0]?.id ?? null);
  };
  const openSettings = () => {
    setSettingsOpen(true);
    onOpenSettings();
  };
  const goHome = () => {
    translate.setValue(0);
    setSettingsOpen(false);
    setCalendarEditing(false);
    setDashboardCalendar(false);
    setScreen(CALENDAR);
    if (items[0]) openChallengeCalendar(items[0].id, false);
    else switchCalendarTab('active');
  };
  const closeMenu = () => setMenuOpen(false);

  const selectLoadedChallenge = useCallback((selected?: Challenge) => {
    setSelectedId(selected?.id ?? null);
    setCalendarStatus(selected?.status ?? 'active');
  }, []);

  function showCalendar(resetDashboardBack = false) {
    if (resetDashboardBack) setDashboardCalendar(false);
    setScreen(CALENDAR);
  }

  return {
    screen, settingsOpen, setSettingsOpen, previewOnboarding, setPreviewOnboarding,
    menuOpen, setMenuOpen, collapsedMenuSections, setCollapsedMenuSections,
    calendarItems, calendarStatus, selectedIndex, selectedId, calendarSelectedId, setSelectedId,
    calendarEditing, setCalendarEditing, pager, period, setPeriod, dashboardStatus, setDashboardStatus,
    dashboardCalendar, fromDashboard, calendarHidden, dashboardHidden, translate, closeGesture,
    goBack, goHome, closeMenu, openDetails, showCreate, openCreate, openOverview, openChallengeCalendar,
    switchCalendarTab, openSettings, selectLoadedChallenge, showCalendar,
  };
}

import React from 'react';
import { Image } from 'react-native';

const assets = {
  menu: require('../../assets/ui-icons/menu.png'),
  plus: require('../../assets/ui-icons/plus.png'),
  check: require('../../assets/ui-icons/check.png'),
  'minus-circle': require('../../assets/ui-icons/minus-circle.png'),
  heart: require('../../assets/ui-icons/heart.png'),
  circle: require('../../assets/ui-icons/circle.png'),
  clock: require('../../assets/ui-icons/clock.png'),
  edit: require('../../assets/ui-icons/edit.png'),
  star: require('../../assets/ui-icons/star.png'),
  'star-filled': require('../../assets/ui-icons/star-filled.png'),
  'confetti-twist': require('../../assets/ui-effects/confetti-twist.png'),
  'chevron-right': require('../../assets/ui-icons/chevron-right.png'),
  'chevron-left': require('../../assets/ui-icons/chevron-left.png'),
  'chevron-up': require('../../assets/ui-icons/chevron-up.png'),
  'chevron-down': require('../../assets/ui-icons/chevron-down.png'),
  calendar: require('../../assets/ui-icons/calendar.png'),
  chart: require('../../assets/ui-icons/chart.png'),
  bookmark: require('../../assets/ui-icons/bookmark.png'),
  target: require('../../assets/ui-icons/target.png'),
  flag: require('../../assets/ui-icons/flag.png'),
  close: require('../../assets/ui-icons/close.png'),
  settings: require('../../assets/ui-icons/settings.png'),
  refresh: require('../../assets/ui-icons/refresh.png'),
  play: require('../../assets/ui-icons/play.png'),
  grip: require('../../assets/ui-icons/grip.png'),
};

export type IconName = keyof typeof assets;

export function Icon({ name, color, size = 18 }: { name: IconName; color: string; size?: number }) {
  return <Image source={assets[name]} accessible={false} aria-hidden
    style={{ width: size, height: size, tintColor: color }} />;
}

/**
 * RangeSlider Component - Kontrast Live Studio
 * Physical hardware fader (recessed groove, glowing fill, beveled frosted collar,
 * molded grip cap with knurled ridges) backed by a controlled <input type="range">
 * with reliable cross-browser double-click reset.
 */

import React, { useMemo, useRef } from 'react';

export interface RangeSliderProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'size'> {
  onReset: () => void;
  orientation?: 'horizontal' | 'vertical';
  accent?: 'sky' | 'emerald';
  size?: 'sm' | 'md';
}

const HORIZONTAL_STRUT_REGEX = /\b(h-1|h-1\.5|h-2|h-2\.5|h-3|accent-\S+)\b/g;
const VERTICAL_TOKEN_REGEX = /(writing-mode:vertical|slider-vertical)/;
const COMPACT_WIDTH_REGEX = /\bw-(10|12|14|16)\b/;

export const RangeSlider: React.FC<RangeSliderProps> = ({
  onReset,
  onChange,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  onMouseDown,
  onDoubleClick,
  className = '',
  orientation,
  accent = 'sky',
  size,
  min = 0,
  max = 100,
  value,
  defaultValue,
  disabled,
  title,
  ...rest
}) => {
  const lastDownRef = useRef<{ time: number; x: number; y: number }>({
    time: 0,
    x: 0,
    y: 0,
  });
  const lastUpTimeRef = useRef<number>(0);
  const suppressUntilRef = useRef<number>(0);

  const isVertical =
    orientation === 'vertical' || VERTICAL_TOKEN_REGEX.test(className);
  const isCompact =
    !isVertical && (size === 'sm' || COMPACT_WIDTH_REGEX.test(className));

  const minNum = Number(min);
  const maxNum = Number(max);
  const valNum = Number(value ?? defaultValue ?? minNum);
  const span = maxNum - minNum;
  const ratio =
    span > 0 && Number.isFinite(valNum)
      ? Math.min(1, Math.max(0, (valNum - minNum) / span))
      : 0;

  const isBipolar = minNum < 0 && maxNum > 0 && span > 0;
  const zeroRatio = isBipolar ? Math.min(1, Math.max(0, (0 - minNum) / span)) : 0;

  const wrapperClassName = useMemo(() => {
    if (isVertical) {
      return className
        .replace(/\[writing-mode:[^\]]+\]/g, '')
        .replace(/\[direction:[^\]]+\]/g, '')
        .replace(/\[-webkit-appearance:[^\]]+\]/g, '')
        .trim();
    }
    return className.replace(HORIZONTAL_STRUT_REGEX, '').trim();
  }, [className, isVertical]);

  const triggerReset = () => {
    suppressUntilRef.current = performance.now() + 200;
    onReset();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLInputElement>) => {
    const now = performance.now();
    const prev = lastDownRef.current;
    const dist = Math.hypot(e.clientX - prev.x, e.clientY - prev.y);
    const isSecondTap =
      e.button === 0 &&
      lastUpTimeRef.current >= prev.time &&
      now - prev.time < 380 &&
      dist <= 10;

    if (isSecondTap) {
      e.preventDefault();
      lastDownRef.current = { time: 0, x: 0, y: 0 };
      triggerReset();
      return;
    }

    lastDownRef.current = { time: now, x: e.clientX, y: e.clientY };
    onPointerDown?.(e);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLInputElement>) => {
    lastUpTimeRef.current = performance.now();
    onPointerUp?.(e);
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLInputElement>) => {
    lastUpTimeRef.current = performance.now();
    onPointerCancel?.(e);
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLInputElement>) => {
    if (performance.now() < suppressUntilRef.current) {
      e.preventDefault();
      return;
    }
    onMouseDown?.(e);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (performance.now() < suppressUntilRef.current) {
      return;
    }
    onChange?.(e);
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLInputElement>) => {
    if (performance.now() >= suppressUntilRef.current) {
      triggerReset();
    }
    onDoubleClick?.(e);
  };

  const fillClassHorizontal =
    accent === 'emerald' ? 'studio-fader-fill-emerald' : 'studio-fader-fill-sky';

  if (isVertical) {
    const capH = 22;
    const capCenterBottom = `calc(${capH / 2}px + (100% - ${capH}px) * ${ratio})`;

    return (
      <div
        className={`relative w-7 flex items-center justify-center select-none group ${
          disabled ? 'opacity-50 pointer-events-none' : ''
        } ${wrapperClassName}`}
        title={title}
      >
        {/* Recessed Vertical Hardware Groove */}
        <div className="relative w-[9px] h-full rounded-full studio-fader-groove-vertical overflow-hidden pointer-events-none">
          {/* 0 dB center notch */}
          <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-[1px] bg-slate-500/45 z-10" />
          {/* Active Illuminated Fill */}
          <div
            className="absolute left-[1px] right-[1px] bottom-[1px] rounded-full studio-fader-fill-sky-v"
            style={{
              height:
                ratio <= 0.005
                  ? '0px'
                  : `calc(${capH / 2 - 1}px + (100% - ${capH}px) * ${ratio})`,
            }}
          />
        </div>

        {/* Physical Mixing Console Vertical Fader Cap */}
        <div
          className="absolute left-1/2 -translate-x-1/2 translate-y-1/2 w-[22px] h-[22px] rounded-[7px] p-[2.5px] studio-fader-cap pointer-events-none z-10 transition-transform duration-75 group-hover:brightness-110"
          style={{ bottom: capCenterBottom }}
        >
          <div className="w-full h-full rounded-[4.5px] studio-fader-cap-core flex flex-col items-center justify-center gap-[2px]">
            <span className="w-2.5 h-[1.5px] rounded-full studio-fader-ridge-h" />
            <span className="w-2.5 h-[1.5px] rounded-full studio-fader-ridge-h" />
            <span className="w-2.5 h-[1.5px] rounded-full studio-fader-ridge-h" />
            <span className="w-2.5 h-[1.5px] rounded-full studio-fader-ridge-h" />
          </div>
        </div>

        {/* Native Range Overlay for Accurate Keyboard, Drag & Double-Click Reset */}
        <input
          {...rest}
          min={min}
          max={max}
          value={value}
          defaultValue={defaultValue}
          disabled={disabled}
          title={title}
          type="range"
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onMouseDown={handleMouseDown}
          onChange={handleChange}
          onDoubleClick={handleDoubleClick}
          className="absolute inset-0 w-full h-full opacity-0 cursor-ns-resize z-20 m-0 [writing-mode:vertical-lr] [direction:rtl] [-webkit-appearance:slider-vertical]"
        />
      </div>
    );
  }

  const capW = isCompact ? 16 : 28;
  const capH = isCompact ? 12 : 17;
  const grooveH = isCompact ? 'h-[6px]' : 'h-[9px]';
  const hitH = isCompact ? 'h-4' : 'h-5';

  const capCenterLeft = `calc(${capW / 2}px + (100% - ${capW}px) * ${ratio})`;
  const zeroCenterLeft = `calc(${capW / 2}px + (100% - ${capW}px) * ${zeroRatio})`;

  const fillStartLeft = isBipolar
    ? `calc(${capW / 2}px + (100% - ${capW}px) * ${Math.min(zeroRatio, ratio)})`
    : '1px';
  const fillWidth = isBipolar
    ? `calc((100% - ${capW}px) * ${Math.abs(ratio - zeroRatio)})`
    : ratio <= 0.005
    ? '0px'
    : `calc(${capW / 2 - 1}px + (100% - ${capW}px) * ${ratio})`;

  const ridgeCount = isCompact ? 3 : 6;

  return (
    <div
      className={`relative ${hitH} flex items-center select-none group ${
        disabled ? 'opacity-50 pointer-events-none' : ''
      } ${wrapperClassName}`}
      title={title}
    >
      {/* Recessed Horizontal Hardware Groove */}
      <div
        className={`relative w-full ${grooveH} rounded-full studio-fader-groove overflow-hidden pointer-events-none`}
      >
        {isBipolar && (
          <div
            className="absolute top-0 bottom-0 w-[1.5px] -translate-x-1/2 bg-slate-400/50 z-10"
            style={{ left: zeroCenterLeft }}
          />
        )}

        {/* Active Illuminated Fill */}
        <div
          className={`absolute top-[1px] bottom-[1px] rounded-full ${fillClassHorizontal}`}
          style={{
            left: fillStartLeft,
            width: fillWidth,
          }}
        />
      </div>

      {/* Physical Frosted-Bevel Cap with Knurled Grip Ridges */}
      <div
        className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full studio-fader-cap pointer-events-none z-10 transition-[filter] duration-75 group-hover:brightness-110 ${
          isCompact ? 'p-[1.5px]' : 'p-[2.5px]'
        }`}
        style={{
          left: capCenterLeft,
          width: `${capW}px`,
          height: `${capH}px`,
        }}
      >
        <div className="w-full h-full rounded-full studio-fader-cap-core flex items-center justify-center gap-[2px]">
          {Array.from({ length: ridgeCount }).map((_, idx) => (
            <span
              key={idx}
              className={`rounded-full studio-fader-ridge-v ${
                isCompact ? 'w-[1px] h-[5px]' : 'w-[1.5px] h-[7px]'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Native Range Overlay */}
      <input
        {...rest}
        min={min}
        max={max}
        value={value}
        defaultValue={defaultValue}
        disabled={disabled}
        title={title}
        type="range"
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onMouseDown={handleMouseDown}
        onChange={handleChange}
        onDoubleClick={handleDoubleClick}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-20 m-0"
      />
    </div>
  );
};

"use client";
import { mountQuarterTurnSpinner } from '../../src/quarter-turn-spinner.js';
import { createElement, forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

const EMPTY = Object.freeze({});
function indicatorAdapter(mount, methods) {
  return forwardRef(function Indicator(
    { options = EMPTY, onReady, onError, children, dangerouslySetInnerHTML, ...props },
    ref,
  ) {
    if (children != null || dangerouslySetInnerHTML != null)
      throw new TypeError('Place page content beside the indicator.');
    const host = useRef(null);
    const live = useRef(null);
    const latest = useRef(null);
    latest.current = { options, onReady, onError };
    const handle = useRef(null);
    if (!handle.current)
      handle.current = Object.freeze(
        Object.fromEntries(methods.map((name) => [name, (...args) => live.current?.[name](...args)])),
      );
    useImperativeHandle(ref, () => handle.current, []);
    useEffect(() => {
      let controller;
      let active = true;
      try {
        controller = mount(host.current, latest.current.options);
        live.current = controller;
        controller.ready.then(
          () => {
            if (active) latest.current.onReady?.(handle.current);
          },
          (error) => {
            if (active) latest.current.onError?.(error);
          },
        );
      } catch (error) {
        if (!latest.current.onError) throw error;
        latest.current.onError(error);
      }
      return () => {
        active = false;
        controller?.destroy();
        live.current = null;
      };
    }, []);
    useEffect(() => {
      let active = true;
      live.current?.update(options).catch((error) => {
        if (active) latest.current.onError?.(error);
      });
      return () => {
        active = false;
      };
    }, [options]);
    return createElement('div', { ...props, ref: host, 'data-delivery-adapter': 'react' });
  });
}

export const QuarterTurnSpinner = indicatorAdapter(mountQuarterTurnSpinner, [
  'getState',
  'pause',
  'play',
  'togglePause',
  'setProgress',
]);
export default QuarterTurnSpinner;

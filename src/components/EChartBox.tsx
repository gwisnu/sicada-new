import React, { useEffect, useRef } from 'react';
import * as echarts from 'echarts';
import type { ECharts, EChartsCoreOption } from 'echarts';

interface EChartBoxProps {
  option: EChartsCoreOption;
  height?: number;
  className?: string;
  onItemClick?: (dataIndex: number) => void;
}

export const EChartBox: React.FC<EChartBoxProps> = ({
  option,
  height = 280,
  className = '',
  onItemClick,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<ECharts | null>(null);
  const clickRef = useRef(onItemClick);
  clickRef.current = onItemClick;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const instance = echarts.init(el, undefined, { renderer: 'canvas' });
    chartRef.current = instance;

    instance.on('click', (params: { dataIndex?: number }) => {
      if (typeof params.dataIndex === 'number' && clickRef.current) {
        clickRef.current(params.dataIndex);
      }
    });

    const observer = new ResizeObserver(() => {
      instance.resize();
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      instance.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (chartRef.current) {
      chartRef.current.setOption(option, { notMerge: true, lazyUpdate: true });
    }
  }, [option]);

  return (
    <div
      ref={containerRef}
      style={{ height: `${height}px` }}
      className={`w-full ${className}`}
    />
  );
};

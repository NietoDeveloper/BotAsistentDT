/** Puerto hacia motores de cálculo pesado (C++ / Python). `core` no sabe cómo se implementan. */
export type ComputeOp = 'series.summary' | 'series.anomalies' | 'series.ewma';

export interface ComputeResults {
  'series.summary': { count: number; min: number; max: number; mean: number; stddev: number; median: number };
  'series.anomalies': {
    method: 'mad' | 'meanad';
    median: number;
    spread: number;
    anomalies: Array<{ index: number; value: number; score: number }>;
  };
  'series.ewma': { smoothed: number[] };
}

export interface ComputePort {
  call<O extends ComputeOp>(op: O, values: number[], params?: Record<string, number>): Promise<ComputeResults[O]>;
}

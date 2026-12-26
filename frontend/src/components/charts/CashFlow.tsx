/**
 * Trésorerie cumulée : l'investissement de départ, puis les gains nets mois après mois.
 *
 * Projection à rythme constant, celle du calcul de ROI. La surface change de couleur au
 * passage à zéro : c'est le mois où l'investissement est récupéré.
 */
import { useId, useState } from "react";

import { formatDecimal, formatEuro } from "@/lib/format";
import type { ChartTable } from "./ChartPanel";
import { ticks, useWidth } from "./scale";

export interface CashInput {
  capex_eur: number;
  opex_annual_eur: number;
  annual_benefit_eur: number;
  horizon_years: number;
}

const balance = (data: CashInput, month: number) =>
  ((data.annual_benefit_eur - data.opex_annual_eur) / 12) * month - data.capex_eur;

export const cashTable = (data: CashInput): ChartTable => ({
  columns: ["Échéance", "Solde cumulé"],
  rows: Array.from({ length: data.horizon_years * 2 + 1 }, (_, index) => [
    index === 0 ? "Départ" : `${index * 6} mois`,
    formatEuro(balance(data, index * 6)),
  ]),
});

export const breakEven = (data: CashInput) => {
  const monthly = (data.annual_benefit_eur - data.opex_annual_eur) / 12;
  return monthly > 0 ? data.capex_eur / monthly : null;
};

export function CashFlow({ data, height = 280 }: { data: CashInput; height?: number }) {
  const [ref, width] = useWidth();
  const [month, setMonth] = useState<number | null>(null);
  const id = useId();

  const last = data.horizon_years * 12;
  const scale = ticks(Math.min(balance(data, 0), balance(data, last)), Math.max(0, balance(data, last)), 4);
  const [low, high] = [scale[0], scale[scale.length - 1]];
  const left = 58;
  const right = 14;
  const top = 26;
  const bottom = 28;
  const x = (value: number) => left + (value / last) * (width - left - right);
  const y = (value: number) => top + ((high - value) / (high - low)) * (height - top - bottom);
  const zero = y(0);
  const paid = breakEven(data);
  const line = `M${x(0)} ${y(balance(data, 0))}L${x(last)} ${y(balance(data, last))}`;
  const area = `${line}V${zero}H${x(0)}Z`;
  const step = width < 460 ? 12 : 6;

  return (
    <div
      className="chart"
      ref={ref}
      style={{ height }}
      onPointerMove={(event) => {
        const position = event.clientX - event.currentTarget.getBoundingClientRect().left;
        const value = Math.round(((position - left) / (width - left - right)) * last);
        setMonth(value >= 0 && value <= last ? value : null);
      }}
      onPointerLeave={() => setMonth(null)}
    >
      {width > 0 && (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={`Solde de ${formatEuro(balance(data, 0))} au départ à ${formatEuro(balance(data, last))} après ${last} mois`}
        >
          <defs>
            <clipPath id={`${id}-gain`}>
              <rect x={0} y={0} width={width} height={zero} />
            </clipPath>
            <clipPath id={`${id}-loss`}>
              <rect x={0} y={zero} width={width} height={Math.max(0, height - zero)} />
            </clipPath>
          </defs>
          {scale.map((value) => (
            <g key={value}>
              <line className={value === 0 ? "axis" : "grid"} x1={left} x2={width - right} y1={y(value)} y2={y(value)} />
              <text className="tick" x={left - 10} y={y(value) + 4} textAnchor="end">
                {formatEuro(value)}
              </text>
            </g>
          ))}
          {Array.from({ length: last / step + 1 }, (_, index) => index * step).map((value) => (
            <text
              key={value}
              className="tick"
              x={x(value)}
              y={height - 6}
              textAnchor={value === 0 ? "start" : value === last ? "end" : "middle"}
            >
              {value === 0 ? "Départ" : `${value} mois`}
            </text>
          ))}
          {(["gain", "loss"] as const).map((side) => (
            <g key={side} clipPath={`url(#${id}-${side})`} className={`cash-${side}`}>
              <path className="cash-area" d={area} />
              <path className="cash-line" d={line} />
            </g>
          ))}
          <circle className="dot" cx={x(last)} cy={y(balance(data, last))} r={5} />
          <text className="chart-label" x={x(last) - 4} y={y(balance(data, last)) - 12} textAnchor="end">
            {formatEuro(balance(data, last))}
          </text>
          {paid !== null && paid <= last && (
            <g>
              <circle className="dot" cx={x(paid)} cy={zero} r={5} />
              <text className="chart-label" x={x(paid) + 12} y={zero + 20}>
                Récupéré en {formatDecimal(paid)} mois
              </text>
            </g>
          )}
          {month !== null && (
            <g>
              <line className="crosshair" x1={x(month)} x2={x(month)} y1={top} y2={height - bottom} />
              <circle className="dot" cx={x(month)} cy={y(balance(data, month))} r={5} />
            </g>
          )}
        </svg>
      )}
      {month !== null && (
        <div className="chart-tip" style={{ left: Math.min(width - 150, Math.max(0, x(month) - 70)), top: 0 }}>
          <strong>{formatEuro(balance(data, month))}</strong>
          {month === 0 ? "au départ" : `après ${month} mois`}
        </div>
      )}
    </div>
  );
}

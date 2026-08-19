import React from 'react';
import { partnerAction } from '../partners.js';
import { formatDistance } from '../units.js';

/**
 * The card that opens when a listing, trail or quest is selected.
 *
 * One component for all three because they are the same interaction — "you
 * tapped a thing on the map, here is what it is and what you can do with it"
 * — and three near-identical popups would drift apart the first time one of
 * them gained a field.
 */

function Row({ label, children }) {
  if (!children) return null;
  return (
    <div className="mk-card-row">
      <span className="mk-card-key">{label}</span>
      <span className="mk-card-val">{children}</span>
    </div>
  );
}

function Stars({ rating }) {
  const value = Number(rating);
  if (!Number.isFinite(value)) return null;
  return <span className="mk-card-rating">{'★'.repeat(Math.round(value))}<span className="mk-card-rating-num">{value.toFixed(1)}</span></span>;
}

export default function InfoCard({ item, partners, onClose, onDirections }) {
  if (!item) return null;

  if (item.kind === 'trail') {
    return (
      <div className="mk-card" role="dialog" aria-label={item.name}>
        <button className="mk-card-close" onClick={onClose} aria-label="Close">×</button>
        <div className="mk-card-eyebrow" style={{ color: item.color }}>
          {item.difficulty} trek · {formatDistance(item.distanceMeters)}
        </div>
        <h3 className="mk-card-title">{item.name}</h3>
        {item.description && <p className="mk-card-desc">{item.description}</p>}
        <div className="mk-card-actions">
          <button className="mk-card-btn" onClick={() => onDirections?.(item)}>Directions to start</button>
        </div>
      </div>
    );
  }

  if (item.kind === 'quest') {
    return (
      <div className="mk-card is-quest" role="dialog" aria-label={item.name}>
        <button className="mk-card-close" onClick={onClose} aria-label="Close">×</button>
        <div className="mk-card-eyebrow mk-card-quest-flag">Side-quest unlocked</div>
        <h3 className="mk-card-title">{item.name}</h3>
        <p className="mk-card-desc">{item.prompt}</p>
        {item.reward && <div className="mk-card-reward">Badge earned — {item.reward}</div>}
      </div>
    );
  }

  /* A listing. `meta` carries everything the map itself doesn't use. */
  const meta = item.meta ?? item;
  const action = partnerAction(item, partners);

  return (
    <div className="mk-card" role="dialog" aria-label={item.label ?? item.name}>
      <button className="mk-card-close" onClick={onClose} aria-label="Close">×</button>
      {item.category && (
        <div className="mk-card-eyebrow" style={{ color: item.color }}>{item.category}</div>
      )}
      <h3 className="mk-card-title">{item.label ?? item.name}</h3>

      <div className="mk-card-rows">
        <Row label="Address">{meta.address}</Row>
        <Row label="Phone">
          {meta.phone ? <a href={`tel:${String(meta.phone).replace(/\s+/g, '')}`}>{meta.phone}</a> : null}
        </Row>
        <Row label="Rating"><Stars rating={meta.rating} /></Row>
      </div>

      <div className="mk-card-actions">
        <button className="mk-card-btn" onClick={() => onDirections?.(item)}>Directions</button>
        {action && (
          /* rel="noopener" because target=_blank otherwise hands the opened
             page a reference back to this one via window.opener. */
          <a
            className={`mk-card-btn is-partner is-${action.id}`}
            href={action.href}
            target="_blank"
            rel="noopener noreferrer"
          >
            {action.label}
          </a>
        )}
      </div>
    </div>
  );
}

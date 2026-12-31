import React from 'react';
import '../styles/PrintX.css';

// The two strokes of the grease pencil, drawn as rough shapes and not as lines.
const PENCIL =
    'M2 1.8L2.6 3.2L3.3 4.2L4.3 5L5.2 6.1L6.2 7L7.2 8L8.4 8.9L9.4 10L10.5 11L11.6 12.1L13 13L13.8 14.5L15.2 15.5L16 14.9L15.2 13.4L14.1 12.1L13.1 10.8L12.1 9.6L11 8.5L10.2 7.1L9.1 6.1L8.2 4.9L7.2 4L6.1 3L5 2.3L3.8 1.6L2.6 1.1Z' +
    'M14.8 1.9L13.7 2.4L12.6 3L11.8 4L10.7 4.8L9.5 5.6L8.5 6.7L7.7 8L6.6 9L5.6 10.2L4.4 11.4L3.4 12.8L2.1 14L1.1 15.5L1.6 16L3.3 15.1L4.3 13.7L5.5 12.4L6.8 11.4L8.1 10.5L9.2 9.4L10.5 8.7L11.4 7.6L12.3 6.6L13.2 5.7L14.1 4.8L14.9 3.9L15.6 2.9Z';

// The small × at the top right of a print on a phone: it takes the print off the line. A little
// light is around it for dark photos.
export default function PrintX({ title, onRemove }) {
    return (
        <button type="button" className="print-x" aria-label={`Remove ${title}`} onClick={onRemove}>
            <svg className="x-pencil" viewBox="0 0 17 17" strokeLinejoin="round" aria-hidden="true">
                <path d={PENCIL} fill="none" stroke="#fbfaf6" strokeOpacity="0.42" strokeWidth="1.3" />
                <path d={PENCIL} fill="#c22314" />
            </svg>
        </button>
    );
}

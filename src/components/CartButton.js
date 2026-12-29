import React, { useRef } from 'react';
import { addToCart, removeFromCart, useCart } from '../utils/cart';
import { sayInCart } from '../utils/cartLine';
import '../styles/CartButton.css';

// The add to cart graphic "Dashes". In the cart = on; its look and its moves are
// all in CartButton.css. wordsNear() gives the elements whose words the short
// line beside it has to keep clear of; added is what that line says instead of
// "Added to cart".
function CartButton({ id, title, tabIndex, wordsNear, added, buttonRef }) {
    const on = useCart().includes(id);
    const lineRef = useRef(null);
    return (
        <button
            type="button"
            ref={buttonRef}
            className={`cart-dash${on ? ' is-on' : ''}`}
            aria-pressed={on}
            aria-label={`Add ${title} to cart`}
            tabIndex={tabIndex}
            onClick={(event) => {
                event.stopPropagation();
                if (on) removeFromCart(id);
                else addToCart(id);
                sayInCart(lineRef.current, !on, wordsNear, added);
            }}
        >
            <svg className="cart-dash-ring" viewBox="0 0 376 376" aria-hidden="true">
                <rect x="11" y="11" width="354" height="354" rx="60" pathLength="128" />
            </svg>
            <span className="cart-dash-tile">
                <span className="cart-dash-face cart-dash-white"><i /><i /><i /></span>
                <span className="cart-dash-face cart-dash-black"><i /><i /><i /></span>
            </span>
            <span className="cart-line" ref={lineRef} aria-hidden="true" />
        </button>
    );
}

export default CartButton;

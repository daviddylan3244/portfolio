import { addToCart, isInCart, removeFromCart } from './cart';
import { clearLine, sayInCart } from './cartLine';
import { photoId } from './storeItems';
import '../styles/CartButton.css';

// The add to cart graphic on an opened photo. On = the photo is in the cart.
export const CART_MARK_PX = 44;

// wordsNear() gives the elements with the photo's own words.
export const createCartMark = (className, wordsNear) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `cart-dash stream-cart ${className}`;
    el.innerHTML = '<svg class="cart-dash-ring" viewBox="0 0 376 376" aria-hidden="true">'
        + '<rect x="11" y="11" width="354" height="354" rx="60" pathLength="128"/></svg>'
        + '<span class="cart-dash-tile">'
        + '<span class="cart-dash-face cart-dash-white"><i></i><i></i><i></i></span>'
        + '<span class="cart-dash-face cart-dash-black"><i></i><i></i><i></i></span></span>'
        + '<span class="cart-line" aria-hidden="true"></span>';
    const line = el.lastChild;
    let number = null;
    const show = () => {
        const on = number !== null && isInCart(photoId(number));
        el.classList.toggle('is-on', on);
        el.setAttribute('aria-pressed', String(on));
    };
    el.addEventListener('click', (event) => {
        event.stopPropagation();
        if (number === null) return;
        const on = !isInCart(photoId(number));
        if (on) addToCart(photoId(number));
        else removeFromCart(photoId(number));
        show();
        sayInCart(line, on, wordsNear);
    });
    // Another photo is behind it now: its state is there at once, without a move.
    const setPhoto = (spec, title) => {
        number = spec?.number ?? null;
        clearLine(line);
        el.setAttribute('aria-label', title ? `Add ${title} to cart` : 'Add to cart');
        el.classList.add('is-still');
        show();
        void el.offsetWidth;
        el.classList.remove('is-still');
    };
    return { el, setPhoto };
};

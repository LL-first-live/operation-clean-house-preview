import './styles/main.css';
import { Game } from './game/Game.js';

const mobileHint = document.getElementById('mobile-hint');
const mobileHintClose = document.getElementById('mobile-hint-close');
if (mobileHint && mobileHintClose) {
  mobileHintClose.addEventListener('click', () => mobileHint.classList.add('hidden'));
}

const container = document.getElementById('game-container');
new Game(container);

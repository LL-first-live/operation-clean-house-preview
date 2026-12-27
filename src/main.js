import './styles/main.css';
import { Game } from './game/Game.js';

const container = document.getElementById('game-container');
new Game(container);

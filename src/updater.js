'use strict';
// Community 0.1: distribuição manual. Nunca procura o canal proprietário.
const { app } = require('electron');
const state = { state: 'dev', version: null, notes: '', percent: 0, error: null, current: app.getVersion() };
function init(send) { send('update:state', get()); }
function check() { return Promise.resolve(get()); }
function install() { return false; }
function get() { return { ...state }; }
module.exports = { init, check, install, get };

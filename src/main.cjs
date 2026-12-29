const { start } = require('./shell/controller.js');
const { WorkspaceStore } = require('./model/store.js');

start(require('electron'), WorkspaceStore);

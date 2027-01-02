'use strict';
const Story = {
  log: [], near: () => false, space: () => false, plan: () => [],
  act: () => 0, clock: () => '', time: () => '',
  leave() { for (const id of ['frein','fin','pages','vig','log','cri']) document.getElementById(id).hidden = true; },
  draw() { signPlate.visible = false; },
  sign() {}, cam() {}, mark() {}, open() {}, pagesOk() {}, goOn() {},
  start() {}, tick() {}, pass() {}, lost() {}, rewound() {}, hushVoice() {},
  section() {}, enterSpace() {}, step() {}, scene() {}, translate() {}
};
const story20 = () => false;

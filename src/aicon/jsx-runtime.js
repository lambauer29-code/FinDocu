import * as R from "react/jsx-runtime";
import { makeWrap } from "./wrap.js";
const fix = makeWrap(R);
export const Fragment = R.Fragment;
export const jsx = (type, props, key) => R.jsx(type, fix(type, props), key);
export const jsxs = (type, props, key) => R.jsxs(type, fix(type, props), key);

import * as D from "react/jsx-dev-runtime";
import * as R from "react/jsx-runtime";
import { makeWrap } from "./wrap.js";
const fix = makeWrap(R);
export const Fragment = D.Fragment;
export const jsxDEV = (type, props, key, isStatic, source, self) => D.jsxDEV(type, fix(type, props), key, isStatic, source, self);

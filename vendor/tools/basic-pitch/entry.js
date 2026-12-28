import * as tf from '@tensorflow/tfjs-core';
import { GraphModel } from '@tensorflow/tfjs-converter';
import { setWasmPaths, wasm } from '@tensorflow/tfjs-backend-wasm';
import { outputToNotesPoly, noteFramesToTime } from './toMidi.js';
globalThis.BP = { tf, GraphModel, setWasmPaths, outputToNotesPoly, noteFramesToTime };

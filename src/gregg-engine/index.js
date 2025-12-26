/**
 * ============================================================================
 * GREGG SHORTHAND ENGINE - ES6 Module Wrapper
 * ============================================================================
 * 
 * This file serves as the main entry point for the Gregg shorthand engine.
 * It loads all the necessary scripts in the correct order and exports
 * the key functions and classes for React component usage.
 * 
 * USAGE:
 * import { 
 *   Point, 
 *   DTWRecognizer, 
 *   renderEnglishWord, 
 *   createSVGFromChars, 
 *   GREGG_DICTIONARY 
 * } from '../gregg-engine';
 * 
 * ============================================================================
 */

// Import all scripts in the correct load order
// These files use window globals, so they must be loaded in sequence
import './dictionary_full.js';  // GREGG_DICTIONARY
import './point.js';             // Point, p(), pp()
import './paths.js';             // PATHS
import './char.js';              // Char, CharSpace, etc.
import './gregg.js';             // GreggChar classes
import './renderer.js';          // Rendering functions
import './dtw_recognizer.js';    // DTWRecognizer

// Export Point class
export const Point = window.Point;

// Export Point helper functions
export const p = window.p;
export const pp = window.pp;

// Export Char classes
export const Char = window.Char;
export const CharSpace = window.CharSpace;
export const CharNewline = window.CharNewline;
export const GreggChar = window.GreggChar;

// Export paths data
export const PATHS = window.PATHS;

// Export dictionary
export const GREGG_DICTIONARY = window.GREGG_DICTIONARY;

// Export DTW Recognizer
export const DTWRecognizer = window.DTWRecognizer;

// Export renderer functions
export const renderEnglishWord = window.renderEnglishWord;
export const renderEnglishText = window.GreggRenderer?.renderEnglishText;
export const renderDirectGrascii = window.renderDirectGrascii;
export const createSVGFromChars = window.createSVGFromChars;
export const animateStrokes = window.animateStrokes;
export const extractPointsFromSVG = window.extractPointsFromSVG;
export const extractStrokesFromSVG = window.extractStrokesFromSVG;
export const extractStrokesByPenLift = window.extractStrokesByPenLift;
export const calculatePathLength = window.calculatePathLength;

// Export renderer object for advanced usage
export const GreggRenderer = window.GreggRenderer;

// Default export with all functions
export default {
  // Classes
  Point,
  Char,
  CharSpace,
  CharNewline,
  GreggChar,
  DTWRecognizer,
  
  // Data
  PATHS,
  GREGG_DICTIONARY,
  
  // Functions
  p,
  pp,
  renderEnglishWord,
  renderEnglishText,
  renderDirectGrascii,
  createSVGFromChars,
  animateStrokes,
  extractPointsFromSVG,
  extractStrokesFromSVG,
  extractStrokesByPenLift,
  calculatePathLength,
  
  // Renderer object
  GreggRenderer
};

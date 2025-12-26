/**
 * ============================================================================
 * GREGG SHORTHAND RENDERER - renderer.js
 * ============================================================================
 * 
 * High-level rendering functions for converting English/Grascii to SVG.
 * Uses the core engine (gregg.js, char.js, paths.js) for actual rendering.
 * 
 * MAIN FUNCTIONS:
 * - renderEnglishWord(word)      → Render single word to SVG
 * - renderEnglishText(text)      → Render sentence to chars
 * - renderDirectGrascii(notation)→ Render Grascii notation to chars
 * - createSVGFromChars(chars)    → Create SVG element from chars
 * - grasciiToEnglish(notation)   → Lookup English from Grascii
 * - tokenizeGrascii(notation)    → Parse notation into tokens
 * - grasciiToChars(notation)     → Convert to Char objects
 * 
 * DEPENDENCIES (load in this order):
 * 1. dictionary_full.js (GREGG_DICTIONARY)
 * 2. point.js (Point class)
 * 3. paths.js (SVG path definitions)
 * 4. char.js (Char, CharSpace, CharDisjoin, CharOver, CharTick, CharWunderbar)
 * 5. gregg.js (GreggChar classes)
 * 6. renderer.js (this file)
 * 
 * LICENSE: MIT
 */

// ============================================================================
// CONFIGURATION
// ============================================================================
const SVG_SCALE = 4;          // Scale factor for larger SVG output
const WORD_SPACING = 15;      // Space between words in a sentence
const STROKE_DURATION = 0.4;  // Animation duration per stroke (seconds)

// ============================================================================
// REVERSE DICTIONARY (Grascii → English)
// ============================================================================
let REVERSE_DICTIONARY = null;

/**
 * Build reverse dictionary for Grascii → English lookups
 * @returns {Object} Map of Grascii notation to array of English words
 */
function buildReverseDictionary() {
    if (REVERSE_DICTIONARY) return REVERSE_DICTIONARY;
    
    REVERSE_DICTIONARY = {};
    for (const [english, grascii] of Object.entries(GREGG_DICTIONARY)) {
        if (!REVERSE_DICTIONARY[grascii]) {
            REVERSE_DICTIONARY[grascii] = [];
        }
        REVERSE_DICTIONARY[grascii].push(english);
    }
    return REVERSE_DICTIONARY;
}

/**
 * Look up English word(s) from Grascii notation
 * @param {string} grascii - Grascii notation
 * @returns {string[]} Array of possible English words
 */
function grasciiToEnglish(grascii) {
    const reverseDict = buildReverseDictionary();
    return reverseDict[grascii] || [];
}

// ============================================================================
// TOKENIZATION
// ============================================================================

/**
 * Tokenize Grascii notation into individual stroke tokens
 * Handles multi-character tokens like CH, NG, A&', JNT, etc.
 * @param {string} notation - Grascii notation string
 * @returns {string[]} Array of tokens
 */
function tokenizeGrascii(notation) {
    const tokens = [];
    let i = 0;

    // Multi-character tokens (sorted by length - longest first for greedy matching)
    const multiCharTokens = [
        // 4-character
        'A&E',
        // 3-character
        'JNT', 'JND', 'PND', 'PNT', "A&'",
        // 2-character
        'CH', 'LD', 'NG', 'NK', 'TN', 'DN', 'TM', 'DM',
        'NT', 'MT', 'ND', 'MD', 'DF', 'DV', 'TV',
        'SS', 'XS', 'MN', 'MM', 'DT', 'TD', 'DD',
        'SH', 'TH', 'AE', 'EU', 'AU', 'OE', 'SL'
    ];

    while (i < notation.length) {
        let matched = false;

        // Try to match multi-character tokens first
        for (const token of multiCharTokens) {
            if (notation.substr(i, token.length) === token) {
                tokens.push(token);
                i += token.length;
                matched = true;
                break;
            }
        }

        // If no multi-char match, take single character
        if (!matched) {
            const char = notation[i];
            // Skip special characters that aren't strokes
            // Also skip unknown chars like ~, `, etc.
            const skipChars = ['-', '\\\\', '`', ' ', ',', '.', '!', '?'];
            if (!skipChars.includes(char)) {
                // Map Z and X to S (no dedicated strokes in Gregg)
                if (char === 'Z' || char === 'z') {
                    tokens.push('S');
                } else if (char === 'X' || char === 'x') {
                    tokens.push('S');
                } else if (char === '~' || char === '^' || char === '|' || char === '_') {
                    // Keep special modifiers as-is (Char.dict handles these)
                    tokens.push(char);
                } else {
                    tokens.push(char);
                }
            }
            i++;
        }
    }

    return tokens;
}

// ============================================================================
// GRASCII TO CHARACTERS CONVERSION
// ============================================================================

/**
 * Convert Grascii notation to character objects
 * 
 * HEAD/TAIL SYSTEM (matching the editor behavior):
 * - First stroke: Head only (no incoming connection needed)
 * - Middle strokes: Head + Tail (incoming + outgoing connections)
 * - Last stroke: Head + Tail (the stroke itself + its ending)
 * 
 * The Head is the main stroke body, Tail is the connector/ending.
 * 
 * @param {string} grasciiNotation - Grascii notation string
 * @returns {Char[]} Array of character objects
 */
function grasciiToChars(grasciiNotation) {
    const chars = [];

    // Tokenize first to handle multi-character tokens
    const tokens = tokenizeGrascii(grasciiNotation);

    for (let i = 0; i < tokens.length; i++) {
        const token = tokens[i];
        
        // Special handling for modifier characters (handled by Char.dict, not GreggChar.dict)
        // ^: disjoiner (pen lift), ~: over (loop-back), |: tick, _: wunderbar (W sound)
        if (token === '^' || token === '~' || token === '|' || token === '_') {
            const specialCtor = Char.dict[token];
            if (specialCtor) {
                chars.push(new specialCtor());
            }
            continue;
        }
        
        const charCtors = GreggChar.dict[token];

        if (!charCtors) {
            console.warn(`No constructor found for token: ${token}`);
            continue;
        }

        // If it's an array, it has Head and Tail variants
        // Head = entry connector (from previous stroke)
        // Tail = main stroke body (leads to next stroke)
        if (Array.isArray(charCtors)) {
            if (tokens.length === 1) {
                // Single stroke word: add both Head and Tail for complete stroke
                chars.push(new charCtors[0]()); // Head (entry)
                chars.push(new charCtors[1]()); // Tail (main body)
            } else if (i === 0) {
                // First stroke: Tail only (no entry connector needed)
                chars.push(new charCtors[1]()); // Tail = main stroke body
            } else {
                // Middle and Last strokes: Head (connector) + Tail (body)
                chars.push(new charCtors[0]()); // Head (connector from prev)
                chars.push(new charCtors[1]()); // Tail (main body)
            }
        } else {
            // Single constructor (no head/tail variants)
            chars.push(new charCtors());
        }
    }

    return chars;
}

// ============================================================================
// LETTER MAPPING (for fallback rendering)
// ============================================================================

/**
 * Convert a word to letter-by-letter Grascii (fallback for unknown words)
 * Note: Some letters don't have direct strokes (z uses S, x uses SS)
 * @param {string} word - English word
 * @returns {string} Grascii notation
 */
function wordToLetterByLetter(word) {
    const letterMap = {
        'a': 'A', 'b': 'B', 'c': 'K', 'd': 'D', 'e': 'E',
        'f': 'F', 'g': 'G', 'h': "'", 'i': 'I', 'j': 'J',
        'k': 'K', 'l': 'L', 'm': 'M', 'n': 'N', 'o': 'O',
        'p': 'P', 'q': 'K', 'r': 'R', 's': 'S', 't': 'T',
        'u': 'U', 'v': 'V', 'w': 'U', 'x': 'S', 'y': 'E',
        'z': 'S'  // Z uses S stroke (no dedicated Z stroke in Gregg)
    };
    
    return word.split('').map(c => letterMap[c] || '').join('');
}

// ============================================================================
// INPUT MODE DETECTION
// ============================================================================

/**
 * Check if a string looks like Grascii notation
 * Grascii is typically ALL CAPS with special chars like & '
 * @param {string} str - Input string
 * @returns {boolean} True if looks like Grascii
 */
function looksLikeGrascii(str) {
    const upperStr = str.replace(/[&'^\-\\]/g, '');
    return upperStr === upperStr.toUpperCase() && /^[A-Z&'^\-\\]+$/.test(str);
}

// ============================================================================
// RENDERING FUNCTIONS
// ============================================================================

/**
 * Render direct Grascii notation
 * @param {string} notation - Grascii notation
 * @returns {Object} Render result with notation, strokeCount, chars, english
 */
function renderDirectGrascii(notation) {
    const tokens = tokenizeGrascii(notation);
    const chars = grasciiToChars(notation);
    const englishWords = grasciiToEnglish(notation);
    
    return {
        notation: notation,
        strokeCount: tokens.length,
        chars: chars,
        english: englishWords.length > 0 ? englishWords.join(', ') : '(not in dictionary)'
    };
}

/**
 * Render English text (word or sentence)
 * @param {string} text - English text
 * @returns {Object} Render result with notation, strokeCount, chars, english
 */
function renderEnglishText(text) {
    const words = text.toLowerCase().split(/\s+/).filter(w => w.length > 0);
    const allChars = [];
    const notations = [];
    const englishWords = [];
    let totalStrokes = 0;

    for (let i = 0; i < words.length; i++) {
        const word = words[i];
        let grascii = GREGG_DICTIONARY[word];
        let usedFallback = false;

        // If word not in dictionary, use letter-by-letter fallback
        if (!grascii) {
            grascii = wordToLetterByLetter(word);
            usedFallback = true;
        }

        const tokens = tokenizeGrascii(grascii);
        const chars = grasciiToChars(grascii);
        
        notations.push(usedFallback ? `[${grascii}]` : grascii);
        englishWords.push(usedFallback ? `[${word}]` : word);
        totalStrokes += tokens.length;
        
        // Add characters
        allChars.push(...chars);

        // Add space between words (except after last word)
        if (i < words.length - 1) {
            allChars.push(new CharSpace());
        }
    }

    return {
        notation: notations.join(' '),
        strokeCount: totalStrokes,
        chars: allChars,
        english: englishWords.join(' ')
    };
}

/**
 * Render a single English word
 * @param {string} word - English word
 * @returns {Object} Render result with notation, strokeCount, chars, english
 */
function renderEnglishWord(word) {
    return renderEnglishText(word);
}

/**
 * Create SVG element from character array
 * @param {Char[]} chars - Array of character objects
 * @param {boolean} animated - Whether to apply animation classes
 * @returns {SVGElement} SVG element
 */
function createSVGFromChars(chars, animated = false) {
    // Use Char.createElements to properly connect and render
    const pos = {x: 20, y: 80, left: 20, right: 20, bottom: 80, row: 80};
    const svgElements = Char.createElements(chars, pos);

    // Calculate tight bounding box from actual SVG content
    const tempDiv = document.createElement('div');
    tempDiv.style.position = 'absolute';
    tempDiv.style.visibility = 'hidden';
    document.body.appendChild(tempDiv);
    
    const tempSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    tempSvg.appendChild(svgElements.cloneNode(true));
    tempDiv.appendChild(tempSvg);
    
    let bbox;
    try {
        bbox = tempSvg.getBBox();
    } catch (e) {
        // Fallback if getBBox fails
        bbox = { x: 0, y: 0, width: pos.right + 40, height: pos.bottom + 40 };
    }
    document.body.removeChild(tempDiv);
    
    // Add small padding around the content
    const padding = 10;
    const viewBoxX = Math.floor(bbox.x - padding);
    const viewBoxY = Math.floor(bbox.y - padding);
    const viewBoxWidth = Math.ceil(bbox.width + padding * 2);
    const viewBoxHeight = Math.ceil(bbox.height + padding * 2);

    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", viewBoxWidth);
    svg.setAttribute("height", viewBoxHeight);
    svg.setAttribute("viewBox", `${viewBoxX} ${viewBoxY} ${viewBoxWidth} ${viewBoxHeight}`);
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");

    if (animated) {
        svg.classList.add('animated');
    }

    // Add elements directly without extra transform
    svg.appendChild(svgElements);
    
    return svg;
}

/**
 * Animate strokes with full path coverage from start to end
 * @param {SVGElement} svg - SVG element to animate
 */
function animateStrokes(svg) {
    const paths = svg.querySelectorAll('path');
    let totalDelay = 0;
    
    // Calculate dynamic stroke-width based on viewBox scale
    // The SVG viewBox is in original coordinates, but rendered size may differ
    const viewBox = svg.getAttribute('viewBox');
    let strokeWidth = 0.6; // default fallback
    
    if (viewBox) {
        const parts = viewBox.split(' ').map(Number);
        const viewBoxWidth = parts[2];
        const viewBoxHeight = parts[3];
        
        // Get rendered size
        const rect = svg.getBoundingClientRect();
        const renderedWidth = rect.width || parseFloat(svg.getAttribute('width')) || viewBoxWidth;
        
        // Calculate scale factor: how much the viewBox is scaled to fit rendered size
        const scale = renderedWidth / viewBoxWidth;
        
        // We want 10px visual stroke, so in viewBox coordinates: 10 / scale
        // But we need to account for the original path coordinates too
        // A good heuristic: base stroke on viewBox size (larger viewBox = thinner stroke needed)
        strokeWidth = Math.max(0.3, Math.min(2, 10 / scale));
    }

    paths.forEach((path, index) => {
        const pathLength = path.getTotalLength();
        
        if (pathLength > 0) {
            // Set dasharray/offset FIRST (based on original path length)
            path.style.strokeDasharray = pathLength;
            path.style.strokeDashoffset = pathLength;
            path.style.setProperty('--path-length', pathLength);
            
            // Apply calculated stroke-width
            path.setAttribute('stroke-width', strokeWidth);
            
            path.style.animation = `draw ${STROKE_DURATION}s linear forwards`;
            path.style.animationDelay = `${totalDelay}s`;
            totalDelay += STROKE_DURATION;
        }
    });
}

// ============================================================================
// SVG POINT EXTRACTION UTILITIES
// ============================================================================

/**
 * Extract all points from SVG paths (used for DTW recognition)
 * @param {SVGElement} svg - SVG element containing paths
 * @returns {Array<{x: number, y: number}>} Array of points
 */
function extractPointsFromSVG(svg) {
    const points = [];
    const paths = svg.querySelectorAll('path');
    
    if (!paths || paths.length === 0) return points;
    
    // Get SVG's CTM (Current Transformation Matrix) for coordinate conversion
    const svgPoint = svg.createSVGPoint();
    
    paths.forEach(path => {
        try {
            const length = path.getTotalLength();
            const numSamples = Math.max(32, Math.floor(length / 5));
            
            // Get the transformation matrix from path to SVG coordinate space
            const ctm = path.getCTM();
            
            for (let i = 0; i <= numSamples; i++) {
                const distance = (i / numSamples) * length;
                const pt = path.getPointAtLength(distance);
                
                // Transform point from path's local space to SVG's coordinate space
                if (ctm) {
                    svgPoint.x = pt.x;
                    svgPoint.y = pt.y;
                    const transformedPt = svgPoint.matrixTransform(ctm);
                    points.push({ x: transformedPt.x, y: transformedPt.y });
                } else {
                    points.push({ x: pt.x, y: pt.y });
                }
            }
        } catch (e) {
            console.warn('Could not extract points from path:', e);
        }
    });
    
    return points;
}

/**
 * Extract strokes separately from SVG (each path = one stroke)
 * @param {SVGElement} svg - SVG element containing paths
 * @returns {Array<Array<{x: number, y: number}>>} Array of strokes, each stroke is an array of points
 */
function extractStrokesFromSVG(svg) {
    const strokes = [];
    const paths = svg.querySelectorAll('path');
    
    if (!paths || paths.length === 0) return strokes;
    
    const svgPoint = svg.createSVGPoint();
    
    paths.forEach((path, index) => {
        try {
            const strokePoints = [];
            const length = path.getTotalLength();
            const numSamples = Math.max(32, Math.floor(length / 5));
            
            const ctm = path.getCTM();
            
            for (let i = 0; i <= numSamples; i++) {
                const distance = (i / numSamples) * length;
                const pt = path.getPointAtLength(distance);
                
                if (ctm) {
                    svgPoint.x = pt.x;
                    svgPoint.y = pt.y;
                    const transformedPt = svgPoint.matrixTransform(ctm);
                    strokePoints.push({ x: transformedPt.x, y: transformedPt.y });
                } else {
                    strokePoints.push({ x: pt.x, y: pt.y });
                }
            }
            
            if (strokePoints.length > 0) {
                strokes.push(strokePoints);
            }
        } catch (e) {
            console.warn('Could not extract points from path:', e);
        }
    });
    
    return strokes;
}

/**
 * Extract strokes from SVG by detecting pen lifts (gaps between paths)
 * Improved version: uses better heuristics for grouping paths into strokes
 * @param {SVGElement} svg - SVG element containing paths
 * @param {number} strokeCount - Expected number of strokes
 * @returns {Array<Array<{x: number, y: number}>>} Array of strokes grouped by pen lifts
 */
function extractStrokesByPenLift(svg, strokeCount) {
    const allPathStrokes = extractStrokesFromSVG(svg);
    
    console.log(`extractStrokesByPenLift: ${allPathStrokes.length} paths, expecting ${strokeCount} strokes`);
    
    if (strokeCount <= 1 || allPathStrokes.length <= 1) {
        // Single stroke word - combine all paths into one stroke
        const combinedPoints = allPathStrokes.flat();
        return combinedPoints.length > 0 ? [combinedPoints] : [];
    }
    
    if (allPathStrokes.length === strokeCount) {
        // Perfect match - each path is a stroke
        console.log(`Path count matches stroke count - using 1:1 mapping`);
        return allPathStrokes;
    }
    
    // Multi-stroke word with more paths than strokes
    // Strategy: Find pen lifts by detecting significant gaps and directional changes
    
    const gaps = [];
    for (let i = 0; i < allPathStrokes.length - 1; i++) {
        const endOfCurrent = allPathStrokes[i][allPathStrokes[i].length - 1];
        const startOfNext = allPathStrokes[i + 1][0];
        const gapDistance = Math.hypot(startOfNext.x - endOfCurrent.x, startOfNext.y - endOfCurrent.y);
        
        // Calculate path lengths for context
        const currentLength = calculatePathLength(allPathStrokes[i]);
        const nextLength = calculatePathLength(allPathStrokes[i + 1]);
        const avgLength = (currentLength + nextLength) / 2;
        
        // Normalized gap score: gap relative to path lengths
        // Large gaps relative to path size are more likely to be pen lifts
        const normalizedGap = avgLength > 0 ? gapDistance / avgLength : gapDistance;
        
        gaps.push({ 
            index: i, 
            distance: gapDistance, 
            normalized: normalizedGap,
            currentLength,
            nextLength
        });
    }
    
    // Sort by normalized gap (not just absolute distance)
    // This better identifies true pen lifts vs. continuous strokes
    gaps.sort((a, b) => b.normalized - a.normalized);
    
    console.log(`Top 3 gaps (normalized):`, gaps.slice(0, 3).map(g => 
        `after path ${g.index}: ${g.distance.toFixed(1)}px (norm: ${g.normalized.toFixed(2)})`
    ));
    
    // Take the top (strokeCount - 1) gaps as pen lifts
    const penLiftIndices = gaps.slice(0, strokeCount - 1).map(g => g.index).sort((a, b) => a - b);
    
    console.log(`Pen lifts identified at path indices: ${penLiftIndices}`);
    
    // Group paths into strokes based on pen lift indices
    const strokes = [];
    let currentStrokePoints = [];
    
    for (let i = 0; i < allPathStrokes.length; i++) {
        currentStrokePoints = currentStrokePoints.concat(allPathStrokes[i]);
        
        if (penLiftIndices.includes(i)) {
            // Pen lift after this path - save stroke and start new one
            strokes.push(currentStrokePoints);
            currentStrokePoints = [];
        }
    }
    
    // Add last stroke
    if (currentStrokePoints.length > 0) {
        strokes.push(currentStrokePoints);
    }
    
    console.log(`Grouped ${allPathStrokes.length} paths into ${strokes.length} strokes`);
    strokes.forEach((stroke, i) => {
        const start = stroke[0];
        const end = stroke[stroke.length - 1];
        console.log(`  Stroke ${i + 1}: ${stroke.length} points, start:(${start.x.toFixed(1)},${start.y.toFixed(1)}) end:(${end.x.toFixed(1)},${end.y.toFixed(1)})`);
    });
    
    return strokes;
}

/**
 * Calculate total path length
 * @param {Array<{x: number, y: number}>} points - Array of points
 * @returns {number} Total path length
 */
function calculatePathLength(points) {
    if (points.length < 2) return 0;
    
    let length = 0;
    for (let i = 1; i < points.length; i++) {
        length += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    }
    return length;
}

// ============================================================================
// EXPORTS (for module usage)
// ============================================================================
// These are available globally when loaded as a script tag
if (typeof window !== 'undefined') {
    window.GreggRenderer = {
        // Configuration
        SVG_SCALE,
        WORD_SPACING,
        STROKE_DURATION,
        
        // Reverse dictionary
        buildReverseDictionary,
        grasciiToEnglish,
        
        // Tokenization & conversion
        tokenizeGrascii,
        grasciiToChars,
        wordToLetterByLetter,
        looksLikeGrascii,
        
        // Rendering
        renderDirectGrascii,
        renderEnglishText,
        renderEnglishWord,
        createSVGFromChars,
        animateStrokes
    };
    
    // Also export commonly used functions directly to window for easier access
    window.renderEnglishWord = renderEnglishWord;
    window.renderDirectGrascii = renderDirectGrascii;
    window.createSVGFromChars = createSVGFromChars;
    window.extractPointsFromSVG = extractPointsFromSVG;
    window.extractStrokesFromSVG = extractStrokesFromSVG;
    window.extractStrokesByPenLift = extractStrokesByPenLift;
    window.calculatePathLength = calculatePathLength;
    window.animateStrokes = animateStrokes;
}

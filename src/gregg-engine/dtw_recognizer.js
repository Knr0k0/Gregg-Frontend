/**
 * ============================================================================
 * DTW (Dynamic Time Warping) RECOGNIZER - dtw_recognizer.js
 * ============================================================================
 *
 * Direction-sensitive gesture recognition using Dynamic Time Warping.
 * Unlike $1 recognizer, this PRESERVES stroke direction and orientation.
 *
 * Perfect for Gregg shorthand where direction matters:
 * - "T" (right) vs "D" (left) are different
 * - "P" (down) vs "B" (up) are different
 *
 * Algorithm:
 * 1. Resample paths to fixed point count
 * 2. Normalize scale (not rotation!)
 * 3. Center paths
 * 4. Compute DTW distance
 * 5. Convert to similarity score
 *
 *
 * LICENSE: MIT
 */

class DTWRecognizer {
    constructor() {
        this.numPoints = 64;        // Resample to 64 points
        this.squareSize = 250;      // Normalize to 250x250 box
        this.origin = { x: 0, y: 0 };
    }

    /**
     * Recognize a drawn path against templates
     * @param {Array} points - User-drawn points [{x, y}, ...]
     * @param {Array} templates - Template objects [{name, points}, ...]
     * @returns {Object} {name, score, allScores}
     */
    recognize(points, templates) {
        console.log('=== DTW Recognition Debug ===');
        console.log('Input points count:', points.length);
        console.log('First 5 input points:', JSON.stringify(points.slice(0, 5)));
        console.log('Last 5 input points:', JSON.stringify(points.slice(-5)));
        
        if (points.length < 2) {
            console.log('ERROR: Too few points (<2)');
            return { name: 'unknown', score: 0, allScores: [] };
        }

        // Preprocess user's stroke (NO rotation!)
        const originalPoints = [...points];
        points = this.resample(points, this.numPoints);
        console.log('After resample:', points.length, 'points');
        points = this.scaleTo(points, this.squareSize);
        console.log('After scale - first point:', JSON.stringify(points[0]), 'last:', JSON.stringify(points[points.length-1]));
        points = this.translateTo(points, this.origin);
        console.log('After translate - first point:', JSON.stringify(points[0]), 'last:', JSON.stringify(points[points.length-1]));

        // Compare against all templates
        let bestDistance = Infinity;
        let bestTemplate = null;
        const allScores = [];

        for (const template of templates) {
            console.log('Template:', template.name);
            console.log('  Template points count:', template.points ? template.points.length : 'NO POINTS!');
            if (template.points && template.points.length > 0) {
                console.log('  Template first point:', JSON.stringify(template.points[0]));
                console.log('  Template last point:', JSON.stringify(template.points[template.points.length-1]));
            }
            
            const distance = this.computeDTW(points, template.points);
            const score = this.distanceToScore(distance);
            console.log('  DTW distance:', distance.toFixed(2), '-> Score:', (score * 100).toFixed(1) + '%');

            allScores.push({ name: template.name, score: score });

            if (distance < bestDistance) {
                bestDistance = distance;
                bestTemplate = template;
            }
        }

        // Sort scores descending
        allScores.sort((a, b) => b.score - a.score);
        console.log('Best match:', bestTemplate?.name, 'Score:', bestTemplate ? (this.distanceToScore(bestDistance) * 100).toFixed(1) + '%' : 'none');
        console.log('=== End Debug ===');

        return {
            name: bestTemplate ? bestTemplate.name : 'unknown',
            score: bestTemplate ? this.distanceToScore(bestDistance) : 0,
            allScores: allScores
        };
    }

    /**
     * Compute DTW distance between two point sequences
     * @param {Array} path1 - First path
     * @param {Array} path2 - Second path
     * @returns {number} DTW distance
     */
    computeDTW(path1, path2) {
        const n = path1.length;
        const m = path2.length;

        // Initialize DTW matrix
        const dtw = Array(n + 1).fill(null).map(() =>
            Array(m + 1).fill(Infinity)
        );
        dtw[0][0] = 0;

        // Fill DTW matrix
        for (let i = 1; i <= n; i++) {
            for (let j = 1; j <= m; j++) {
                const cost = this.euclideanDistance(path1[i - 1], path2[j - 1]);
                dtw[i][j] = cost + Math.min(
                    dtw[i - 1][j],      // insertion
                    dtw[i][j - 1],      // deletion
                    dtw[i - 1][j - 1]   // match
                );
            }
        }

        // Return normalized distance
        return dtw[n][m] / (n + m);
    }

    /**
     * Convert DTW distance to normalized score
     * @param {number} distance - DTW distance
     * @returns {number} Score between 0 and 1
     */
    distanceToScore(distance) {
        // Adaptive scoring with exponential falloff for better discrimination
        // Distance of 0 = perfect match = 100%
        // Distance of 20 = ~50% match
        // Distance of 40 = poor match = ~10%
        const maxDistance = 40;
        const normalizedDist = Math.min(1, distance / maxDistance);
        // Use exponential curve for better score distribution
        const score = Math.max(0, Math.pow(1 - normalizedDist, 1.5));
        return score;
    }

    /**
     * Create template from SVG path data
     * @param {string} name - Template name
     * @param {string} pathData - SVG path 'd' attribute
     * @returns {Object} {name, points}
     */
    createTemplateFromSVGPath(name, pathData) {
        console.log('=== Creating Template ===');
        console.log('Name:', name);
        console.log('Path data length:', pathData ? pathData.length : 'NULL');
        console.log('Path data preview:', pathData ? pathData.substring(0, 200) + '...' : 'NULL');
        
        let points = this.svgPathToPoints(pathData);
        console.log('Extracted points from SVG:', points.length);
        if (points.length > 0) {
            console.log('Raw SVG first point:', JSON.stringify(points[0]));
            console.log('Raw SVG last point:', JSON.stringify(points[points.length - 1]));
        }

        // Flip Y-axis: SVG math coordinates (Y up) -> Canvas coordinates (Y down)
        // This ensures template matches user's canvas drawing orientation
        points = points.map(p => ({ x: p.x, y: -p.y }));
        console.log('After Y-flip first:', JSON.stringify(points[0]), 'last:', JSON.stringify(points[points.length - 1]));

        // Preprocess template (NO rotation!)
        let processed = this.resample(points, this.numPoints);
        console.log('After resample:', processed.length);
        processed = this.scaleTo(processed, this.squareSize);
        processed = this.translateTo(processed, this.origin);
        console.log('Final template points:', processed.length);
        console.log('Final first point:', JSON.stringify(processed[0]));
        console.log('Final last point:', JSON.stringify(processed[processed.length - 1]));
        console.log('=== End Template Creation ===');

        return {
            name: name,
            points: processed
        };
    }

    /**
     * Convert SVG path data to points
     * @param {string} pathData - SVG path 'd' attribute
     * @returns {Array} Points [{x, y}, ...]
     */
    svgPathToPoints(pathData) {
        const points = [];
        const path = new Path2D(pathData);

        // Sample path at regular intervals
        // Create a temporary canvas to sample the path
        const canvas = document.createElement('canvas');
        canvas.width = 1000;
        canvas.height = 1000;
        const ctx = canvas.getContext('2d');

        // Parse path commands manually for more accurate point extraction
        const commands = pathData.match(/[MmLlHhVvCcSsQqTtAaZz][^MmLlHhVvCcSsQqTtAaZz]*/g);
        let currentX = 0, currentY = 0;

        if (commands) {
            commands.forEach(cmd => {
                const type = cmd[0];
                const coords = cmd.slice(1).trim().split(/[\s,]+/).map(Number);

                switch(type) {
                    case 'M': // Move to absolute
                        currentX = coords[0];
                        currentY = coords[1];
                        points.push({x: currentX, y: currentY});
                        break;
                    case 'm': // Move to relative
                        currentX += coords[0];
                        currentY += coords[1];
                        points.push({x: currentX, y: currentY});
                        break;
                    case 'L': // Line to absolute
                        currentX = coords[0];
                        currentY = coords[1];
                        points.push({x: currentX, y: currentY});
                        break;
                    case 'l': // Line to relative
                        currentX += coords[0];
                        currentY += coords[1];
                        points.push({x: currentX, y: currentY});
                        break;
                    case 'C': // Cubic bezier absolute
                        // Sample curve points with higher density for smooth curves
                        const samples = 20; // Increased from 10 to 20
                        for (let i = 0; i <= samples; i++) {
                            const t = i / samples;
                            const x = Math.pow(1-t, 3) * currentX +
                                     3 * Math.pow(1-t, 2) * t * coords[0] +
                                     3 * (1-t) * Math.pow(t, 2) * coords[2] +
                                     Math.pow(t, 3) * coords[4];
                            const y = Math.pow(1-t, 3) * currentY +
                                     3 * Math.pow(1-t, 2) * t * coords[1] +
                                     3 * (1-t) * Math.pow(t, 2) * coords[3] +
                                     Math.pow(t, 3) * coords[5];
                            points.push({x, y});
                        }
                        currentX = coords[4];
                        currentY = coords[5];
                        break;
                    case 'c': // Cubic bezier relative
                        const startX = currentX;
                        const startY = currentY;
                        const samplesRel = 20; // Increased from 10 to 20
                        for (let i = 0; i <= samplesRel; i++) {
                            const t = i / samplesRel;
                            const x = Math.pow(1-t, 3) * startX +
                                     3 * Math.pow(1-t, 2) * t * (startX + coords[0]) +
                                     3 * (1-t) * Math.pow(t, 2) * (startX + coords[2]) +
                                     Math.pow(t, 3) * (startX + coords[4]);
                            const y = Math.pow(1-t, 3) * startY +
                                     3 * Math.pow(1-t, 2) * t * (startY + coords[1]) +
                                     3 * (1-t) * Math.pow(t, 2) * (startY + coords[3]) +
                                     Math.pow(t, 3) * (startY + coords[5]);
                            points.push({x, y});
                        }
                        currentX += coords[4];
                        currentY += coords[5];
                        break;
                }
            });
        }

        return points.length > 0 ? points : [{x: 0, y: 0}];
    }

    /**
     * Resample path to n evenly-spaced points
     * @param {Array} points - Original points
     * @param {number} n - Target point count
     * @returns {Array} Resampled points
     */
    resample(points, n) {
        const I = this.pathLength(points) / (n - 1);
        let D = 0.0;
        const newPoints = [points[0]];

        for (let i = 1; i < points.length; i++) {
            const d = this.euclideanDistance(points[i - 1], points[i]);

            if ((D + d) >= I) {
                const qx = points[i - 1].x + ((I - D) / d) * (points[i].x - points[i - 1].x);
                const qy = points[i - 1].y + ((I - D) / d) * (points[i].y - points[i - 1].y);
                const q = { x: qx, y: qy };
                newPoints.push(q);
                points.splice(i, 0, q);
                D = 0.0;
            } else {
                D += d;
            }
        }

        if (newPoints.length === n - 1) {
            newPoints.push(points[points.length - 1]);
        }

        return newPoints;
    }

    /**
     * Scale points to fit in a square while preserving aspect ratio
     * @param {Array} points - Original points
     * @param {number} size - Target square size
     * @returns {Array} Scaled points
     */
    scaleTo(points, size) {
        const bounds = this.boundingBox(points);
        const newPoints = [];

        // Use uniform scaling to preserve aspect ratio
        // Scale by the larger dimension so shape fits in square
        const scale = size / Math.max(bounds.width, bounds.height);

        // Translate to remove the offset from bounding box min, then scale
        for (let i = 0; i < points.length; i++) {
            const qx = (points[i].x - bounds.minX) * scale;
            const qy = (points[i].y - bounds.minY) * scale;
            newPoints.push({ x: qx, y: qy });
        }

        return newPoints;
    }

    /**
     * Translate points to origin
     * @param {Array} points - Original points
     * @param {Object} origin - Target origin {x, y}
     * @returns {Array} Translated points
     */
    translateTo(points, origin) {
        const c = this.centroid(points);
        const newPoints = [];

        for (let i = 0; i < points.length; i++) {
            const qx = points[i].x + origin.x - c.x;
            const qy = points[i].y + origin.y - c.y;
            newPoints.push({ x: qx, y: qy });
        }

        return newPoints;
    }

    /**
     * Calculate path length
     * @param {Array} points - Path points
     * @returns {number} Total length
     */
    pathLength(points) {
        let d = 0.0;
        for (let i = 1; i < points.length; i++) {
            d += this.euclideanDistance(points[i - 1], points[i]);
        }
        return d;
    }

    /**
     * Calculate Euclidean distance between two points
     * @param {Object} p1 - First point {x, y}
     * @param {Object} p2 - Second point {x, y}
     * @returns {number} Distance
     */
    euclideanDistance(p1, p2) {
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        return Math.sqrt(dx * dx + dy * dy);
    }

    /**
     * Calculate bounding box
     * @param {Array} points - Path points
     * @returns {Object} {minX, minY, maxX, maxY, width, height}
     */
    boundingBox(points) {
        let minX = Infinity, minY = Infinity;
        let maxX = -Infinity, maxY = -Infinity;

        for (let i = 0; i < points.length; i++) {
            minX = Math.min(minX, points[i].x);
            minY = Math.min(minY, points[i].y);
            maxX = Math.max(maxX, points[i].x);
            maxY = Math.max(maxY, points[i].y);
        }

        return {
            minX, minY, maxX, maxY,
            width: maxX - minX,
            height: maxY - minY
        };
    }

    /**
     * Calculate centroid
     * @param {Array} points - Path points
     * @returns {Object} {x, y}
     */
    centroid(points) {
        let x = 0.0, y = 0.0;
        for (let i = 0; i < points.length; i++) {
            x += points[i].x;
            y += points[i].y;
        }
        return { x: x / points.length, y: y / points.length };
    }

    /**
     * Create template directly from points array
     * Better for multi-stroke words where paths are extracted sequentially
     * @param {string} name - Template name
     * @param {Array} points - Points [{x, y}, ...]
     * @returns {Object} {name, points}
     */
    createTemplateFromPoints(name, points) {
        console.log('=== Creating Template from Points ===');
        console.log('Name:', name);
        console.log('Input points count:', points ? points.length : 0);
        
        if (!points || points.length < 2) {
            console.log('ERROR: Not enough points');
            return { name: name, points: [{x: 0, y: 0}] };
        }
        
        console.log('First point:', JSON.stringify(points[0]));
        console.log('Last point:', JSON.stringify(points[points.length - 1]));

        // Preprocess template (NO rotation!)
        let processed = this.resample(points, this.numPoints);
        console.log('After resample:', processed.length);
        processed = this.scaleTo(processed, this.squareSize);
        processed = this.translateTo(processed, this.origin);
        console.log('Final first point:', JSON.stringify(processed[0]));
        console.log('Final last point:', JSON.stringify(processed[processed.length - 1]));
        console.log('=== End Template from Points ===');

        return {
            name: name,
            points: processed
        };
    }

    /**
     * Check if stroke is drawn in reverse direction or at wrong angle
     * @param {Array} userPoints - User drawn stroke points
     * @param {Array} refPoints - Reference stroke points
     * @returns {Object} {reversed, angleDiff, dotProduct}
     */
    checkStrokeDirection(userPoints, refPoints) {
        if (userPoints.length < 2 || refPoints.length < 2) {
            return { reversed: false, angleDiff: 0, dotProduct: 1 };
        }
        
        const userStart = userPoints[0];
        const userEnd = userPoints[userPoints.length - 1];
        const refStart = refPoints[0];
        const refEnd = refPoints[refPoints.length - 1];
        
        // Direction vectors
        const userDirX = userEnd.x - userStart.x;
        const userDirY = userEnd.y - userStart.y;
        const refDirX = refEnd.x - refStart.x;
        const refDirY = refEnd.y - refStart.y;
        
        // Normalize vectors
        const userMag = Math.hypot(userDirX, userDirY);
        const refMag = Math.hypot(refDirX, refDirY);
        
        if (userMag < 0.001 || refMag < 0.001) {
            return { reversed: false, angleDiff: 0, dotProduct: 1 };
        }
        
        const userNormX = userDirX / userMag;
        const userNormY = userDirY / userMag;
        const refNormX = refDirX / refMag;
        const refNormY = refDirY / refMag;
        
        // Dot product for angle
        const dotProduct = userNormX * refNormX + userNormY * refNormY;
        
        // Clamp dot product to [-1, 1] for acos
        const clampedDot = Math.max(-1, Math.min(1, dotProduct));
        
        // Angle in degrees
        const angleDiff = Math.abs(Math.acos(clampedDot) * 180 / Math.PI);
        
        // If dot product is negative, directions are opposite (angle > 90°)
        const reversed = dotProduct < 0;
        
        return { reversed, angleDiff, dotProduct };
    }

    /**
     * Calculate stroke length (total path length)
     * @param {Array} points - Stroke points
     * @returns {number} Total length
     */
    calculateStrokeLength(points) {
        if (points.length < 2) return 0;
        
        let length = 0;
        for (let i = 1; i < points.length; i++) {
            length += this.euclideanDistance(points[i-1], points[i]);
        }
        return length;
    }

    /**
     * Get center point of a stroke
     * @param {Array} points - Stroke points
     * @returns {Object} {x, y}
     */
    getStrokeCenter(points) {
        if (points.length === 0) return { x: 0, y: 0 };
        
        let sumX = 0, sumY = 0;
        for (const p of points) {
            sumX += p.x;
            sumY += p.y;
        }
        
        return {
            x: sumX / points.length,
            y: sumY / points.length
        };
    }

    /**
     * Match user strokes to reference strokes by spatial position
     * to detect if strokes were drawn in wrong order
     * @param {Array} userStrokes - Array of user stroke point arrays
     * @param {Array} refStrokes - Array of reference stroke point arrays
     * @returns {Array} Match info for each user stroke
     */
    matchStrokesByPosition(userStrokes, refStrokes) {
        const matches = [];
        const usedRefIndices = new Set();
        
        for (let i = 0; i < userStrokes.length; i++) {
            const userStroke = userStrokes[i];
            const userCenter = this.getStrokeCenter(userStroke);
            
            let bestMatch = { refIndex: i, distance: Infinity };
            
            // Find closest reference stroke by center position
            for (let j = 0; j < refStrokes.length; j++) {
                if (usedRefIndices.has(j)) continue;
                
                const refStroke = refStrokes[j];
                const refCenter = this.getStrokeCenter(refStroke);
                
                const distance = Math.hypot(userCenter.x - refCenter.x, userCenter.y - refCenter.y);
                
                if (distance < bestMatch.distance) {
                    bestMatch = { refIndex: j, distance };
                }
            }
            
            usedRefIndices.add(bestMatch.refIndex);
            matches.push(bestMatch);
        }
        
        return matches;
    }

    /**
     * Recognize multi-stroke gesture with direction and order validation
     * @param {Array} userStrokes - Array of user stroke point arrays
     * @param {Array} refStrokes - Array of reference stroke point arrays
     * @param {string} name - Name for logging
     * @returns {Object} {score, details, orderPenalty, feedback}
     */
    recognizeMultiStroke(userStrokes, refStrokes, name = 'gesture') {
        console.log('=== Multi-Stroke Recognition ===');
        console.log(`User strokes: ${userStrokes.length}, Reference strokes: ${refStrokes.length}`);
        
        // Filter out tiny strokes
        const validUserStrokes = userStrokes.filter(s => s.length >= 5);
        
        if (validUserStrokes.length !== refStrokes.length) {
            const strokePenalty = Math.min(0.60, Math.abs(validUserStrokes.length - refStrokes.length) * 0.35);
            return {
                score: 0,
                details: [`Wrong stroke count: ${validUserStrokes.length} vs ${refStrokes.length} expected`],
                orderPenalty: strokePenalty,
                feedback: `Wrong stroke count (${validUserStrokes.length} vs ${refStrokes.length} expected)`
            };
        }
        
        // Match strokes by position to detect order issues
        const strokeMatches = this.matchStrokesByPosition(validUserStrokes, refStrokes);
        
        let totalWeightedScore = 0;
        let totalWeight = 0;
        let orderPenalty = 0;
        const strokeDetails = [];
        
        for (let i = 0; i < validUserStrokes.length; i++) {
            const userStroke = validUserStrokes[i];
            const matchInfo = strokeMatches[i];
            const refStroke = refStrokes[matchInfo.refIndex];
            
            // Calculate stroke length for weighting
            const strokeLength = this.calculateStrokeLength(refStroke);
            const weight = Math.max(1, strokeLength); // Weight by length, min 1
            
            // Check if stroke is in wrong order
            if (matchInfo.refIndex !== i) {
                orderPenalty += 0.30; // 30% penalty per out-of-order stroke
                console.log(`Stroke ${i + 1} matches reference stroke ${matchInfo.refIndex + 1} (WRONG ORDER)`);
            }
            
            // Create template for this reference stroke
            const refTemplate = this.createTemplateFromPoints(`${name}_stroke_${matchInfo.refIndex}`, refStroke);
            
            // Compare strokes
            const strokeResult = this.recognize(userStroke, [refTemplate]);
            let strokeScore = strokeResult.score;
            
            // Check stroke direction
            const directionResult = this.checkStrokeDirection(userStroke, refStroke);
            if (directionResult.reversed) {
                strokeScore = Math.max(0, strokeScore - 0.30);
                strokeDetails.push(`Stroke ${i + 1}: REVERSED (-30%)`);
                console.log(`Stroke ${i + 1}: reversed direction`);
            } else if (directionResult.angleDiff > 45) {
                const anglePenalty = Math.min(0.25, directionResult.angleDiff / 180 * 0.4);
                strokeScore = Math.max(0, strokeScore - anglePenalty);
                strokeDetails.push(`Stroke ${i + 1}: Wrong direction -${Math.round(anglePenalty * 100)}%`);
                console.log(`Stroke ${i + 1}: wrong direction (${directionResult.angleDiff.toFixed(0)}°)`);
            } else {
                strokeDetails.push(`Stroke ${i + 1}: ${(strokeScore * 100).toFixed(0)}%`);
            }
            
            console.log(`Stroke ${i + 1}: score=${(strokeScore * 100).toFixed(1)}%, weight=${weight.toFixed(0)}`);
            
            totalWeightedScore += strokeScore * weight;
            totalWeight += weight;
        }
        
        const finalScore = totalWeight > 0 ? Math.max(0, (totalWeightedScore / totalWeight) - orderPenalty) : 0;
        
        return {
            score: finalScore,
            details: strokeDetails,
            orderPenalty: orderPenalty,
            feedback: orderPenalty > 0 ? 'Wrong stroke order! ' + strokeDetails.join(', ') : strokeDetails.join(', ')
        };
    }
}


// Export for module usage
if (typeof window !== 'undefined') {
    window.DTWRecognizer = DTWRecognizer;
}

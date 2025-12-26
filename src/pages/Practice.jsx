import React, { useState, useEffect, useRef } from 'react';
import '../styles.css';

// Import Practice_Engine modules through wrapper
import {
  Point,
  DTWRecognizer,
  renderEnglishWord,
  createSVGFromChars,
  GREGG_DICTIONARY
} from '../gregg-engine';

const PEN_WIDTH = 10;

const Practice = ({ onBack }) => {
  // Canvas references
  const guideCanvasRef = useRef(null);
  const drawCanvasRef = useRef(null);
  
  // State for drawing
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentPoints, setCurrentPoints] = useState([]);
  const [allStrokes, setAllStrokes] = useState([]);
  const [currentWord, setCurrentWord] = useState('');
  const [feedback, setFeedback] = useState('');
  const [score, setScore] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [accuracyDetails, setAccuracyDetails] = useState(null);
  const [dtwScore, setDtwScore] = useState('-');
  const [referenceSvg, setReferenceSvg] = useState(null);
  
  // References for practice
  const recognizerRef = useRef(new DTWRecognizer());
  const referenceDisplayRef = useRef(null);
  const referencePointsRef = useRef([]);
  const expectedStrokeCountRef = useRef(1);

  // Initialize canvases on mount
  useEffect(() => {
    const guideCanvas = guideCanvasRef.current;
    const drawCanvas = drawCanvasRef.current;
    
    if (guideCanvas && drawCanvas) {
      const width = Math.min(1000, window.innerWidth - 40);
      const height = 400;
      
      guideCanvas.width = width;
      guideCanvas.height = height;
      drawCanvas.width = width;
      drawCanvas.height = height;
    }
  }, []);

  // Effect to attach SVG to DOM, extract points, and draw guide overlay
  useEffect(() => {
    if (referenceSvg && referenceDisplayRef.current) {
      referenceDisplayRef.current.innerHTML = '';
      referenceDisplayRef.current.appendChild(referenceSvg.cloneNode(true));

      // Extract reference points from attached SVG using CTM (Current Transform Matrix)
      const allPoints = [];
      const attachedSvg = referenceDisplayRef.current.querySelector('svg');
      const attachedPaths = referenceDisplayRef.current.querySelectorAll('path');
      
      if (attachedSvg) {
        attachedPaths.forEach(path => {
          try {
            const length = path.getTotalLength();
            // Get the transformation matrix from path to SVG coordinate space
            const ctm = path.getCTM();
            
            for (let i = 0; i < length; i += 2) {
              const pt = path.getPointAtLength(i);
              
              // Transform point from path's local space to SVG's coordinate space
              if (ctm) {
                const svgPoint = attachedSvg.createSVGPoint();
                svgPoint.x = pt.x;
                svgPoint.y = pt.y;
                const transformedPt = svgPoint.matrixTransform(ctm);
                allPoints.push(new Point(transformedPt.x, transformedPt.y));
              } else {
                allPoints.push(new Point(pt.x, pt.y));
              }
            }
          } catch (e) {
            // ignore
          }
        });
      }

      if (allPoints.length > 5) {
        referencePointsRef.current = recognizerRef.current.createTemplateFromPoints(currentWord, allPoints);
        console.log(`Reference points extracted: ${allPoints.length} points`);
      }

      // Draw guide overlay on the guide canvas by rendering SVG as image
      const guideCanvas = guideCanvasRef.current;
      if (guideCanvas && attachedSvg) {
        const guideCtx = guideCanvas.getContext('2d');
        guideCtx.clearRect(0, 0, guideCanvas.width, guideCanvas.height);

        // Clone SVG and style it for guide overlay
        const svgClone = attachedSvg.cloneNode(true);
        
        // Style all paths in the clone for guide appearance
        svgClone.querySelectorAll('path').forEach(path => {
          path.setAttribute('stroke', 'rgba(100, 100, 100, 0.4)');
          path.setAttribute('stroke-width', '8');
          path.setAttribute('fill', 'none');
        });

        // Get viewBox - need to shift content to 0,0 for proper centering
        const viewBox = svgClone.getAttribute('viewBox');
        let vbX = 0, vbY = 0, vbWidth = 300, vbHeight = 200;
        if (viewBox) {
          [vbX, vbY, vbWidth, vbHeight] = viewBox.split(' ').map(Number);
          // Reset viewBox to start at 0,0 so content is centered
          svgClone.setAttribute('viewBox', `0 0 ${vbWidth} ${vbHeight}`);
          
          // Shift all paths to compensate for viewBox offset
          svgClone.querySelectorAll('path').forEach(path => {
            const d = path.getAttribute('d');
            if (d) {
              // Apply transform to shift paths
              const existingTransform = path.getAttribute('transform') || '';
              path.setAttribute('transform', `${existingTransform} translate(${-vbX}, ${-vbY})`);
            }
          });
        }

        // Convert SVG to data URL
        const svgData = new XMLSerializer().serializeToString(svgClone);
        const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(svgBlob);

        // Draw SVG as image on canvas
        const img = new Image();
        img.onload = () => {
          // Scale to fit with some padding (70% of canvas size)
          const scale = Math.min(
            guideCanvas.width / vbWidth,
            guideCanvas.height / vbHeight
          ) * 1.1;
          
          const drawWidth = vbWidth * scale;
          const drawHeight = vbHeight * scale;
          
          // Center horizontally and vertically in the canvas (shift left a bit)
          const offsetX = (guideCanvas.width - drawWidth) / 2 - 120;
          const offsetY = (guideCanvas.height - drawHeight) / 2 - 20;

          guideCtx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight);
          URL.revokeObjectURL(url);
          console.log('Guide overlay drawn centered at:', offsetX, offsetY);
        };
        img.src = url;
      }
    }
  }, [referenceSvg, currentWord]);

  // Load word and render reference
  const loadWord = (word) => {
    if (!word) return;

    const entry = GREGG_DICTIONARY[word];
    if (!entry) {
      alert(`Word "${word}" not found in dictionary`);
      return;
    }

    // Clear states first
    setAllStrokes([]);
    setCurrentPoints([]);
    setFeedback('');
    setAccuracyDetails(null);
    setDtwScore('-');

    // Clear draw canvas
    const drawCtx = drawCanvasRef.current?.getContext('2d');
    if (drawCtx) {
      drawCtx.clearRect(0, 0, drawCanvasRef.current.width, drawCanvasRef.current.height);
    }

    // Render guide on canvas
    const guideCtx = guideCanvasRef.current?.getContext('2d');
    if (guideCtx) {
      guideCtx.clearRect(0, 0, guideCanvasRef.current.width, guideCanvasRef.current.height);
    }

    try {
      const result = renderEnglishWord(word);
      const svg = createSVGFromChars(result.chars, false);

      // Size SVG to match canvas
      const drawCanvas = drawCanvasRef.current;
      if (drawCanvas) {
        svg.setAttribute('width', drawCanvas.width);
        svg.setAttribute('height', drawCanvas.height);
      }
      svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');

      // Style the SVG paths
      const paths = svg.querySelectorAll('path');
      paths.forEach(path => {
        path.setAttribute('stroke-width', '10');
        path.setAttribute('vector-effect', 'non-scaling-stroke');
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', '#999');
        path.setAttribute('opacity', '0.5');
      });

      // Get expected stroke count from grascii notation
      const grascii = entry || '';
      const expectedPenLifts = (grascii.match(/\^/g) || []).length;
      expectedStrokeCountRef.current = expectedPenLifts + 1;

      // Set states - this will trigger the useEffect to attach SVG
      setReferenceSvg(svg);
      setCurrentWord(word);

      console.log(`Loaded word: "${word}", expected strokes: ${expectedStrokeCountRef.current}`);
    } catch (error) {
      console.error('Error loading word:', error);
      setFeedback('Error loading word');
    }
  };

  const loadRandomWord = () => {
    const words = Object.keys(GREGG_DICTIONARY);
    const randomWord = words[Math.floor(Math.random() * words.length)];
    loadWord(randomWord);
  };

  const clearCanvas = () => {
    const drawCtx = drawCanvasRef.current?.getContext('2d');
    if (drawCtx) {
      drawCtx.clearRect(0, 0, drawCanvasRef.current.width, drawCanvasRef.current.height);
    }
    setCurrentPoints([]);
    setAllStrokes([]);
    setAccuracyDetails(null);
  };

  const startDrawing = (e) => {
    if (!currentWord) return;
    setIsDrawing(true);

    const drawCanvas = drawCanvasRef.current;
    const rect = drawCanvas.getBoundingClientRect();
    const x = (e.clientX || e.touches?.[0]?.clientX) - rect.left;
    const y = (e.clientY || e.touches?.[0]?.clientY) - rect.top;

    setCurrentPoints([new Point(x, y)]);

    const drawCtx = drawCanvas.getContext('2d');
    drawCtx.beginPath();
    drawCtx.moveTo(x, y);
  };

  const draw = (e) => {
    if (!isDrawing || !currentWord) return;
    e.preventDefault();

    const drawCanvas = drawCanvasRef.current;
    const rect = drawCanvas.getBoundingClientRect();
    const x = (e.clientX || e.touches?.[0]?.clientX) - rect.left;
    const y = (e.clientY || e.touches?.[0]?.clientY) - rect.top;

    setCurrentPoints(prev => [...prev, new Point(x, y)]);

    const drawCtx = drawCanvas.getContext('2d');
    drawCtx.lineCap = 'round';
    drawCtx.lineJoin = 'round';
    drawCtx.strokeStyle = '#2563eb';
    drawCtx.lineWidth = PEN_WIDTH;
    drawCtx.lineTo(x, y);
    drawCtx.stroke();
  };

  const stopDrawing = () => {
    if (!isDrawing || currentPoints.length < 2) {
      setIsDrawing(false);
      return;
    }
    
    // Save completed stroke
    setAllStrokes(prev => [...prev, [...currentPoints]]);
    console.log('Stroke completed. Total strokes:', allStrokes.length + 1);

    setIsDrawing(false);
  };

  const checkDrawing = () => {
    if (!currentWord || allStrokes.length === 0) {
      setFeedback('Please draw something first');
      return;
    }

    try {
      const recognizer = recognizerRef.current;
      
      // Get the combined points from all strokes
      const userPoints = [];
      allStrokes.forEach(stroke => {
        userPoints.push(...stroke);
      });

      if (userPoints.length < 3) {
        setFeedback('Draw more points to recognize');
        return;
      }

      // Create user template from drawn points
      const userTemplate = recognizer.createTemplateFromPoints(currentWord, userPoints);
      
      // Compare with reference using DTW
      if (referencePointsRef.current && referencePointsRef.current.points && referencePointsRef.current.points.length > 0) {
        // Use recognize method which handles preprocessing and comparison
        const result = recognizer.recognize(userPoints, [referencePointsRef.current]);
        const normalizedScore = result.score * 100;

        setDtwScore((1 - result.score).toFixed(2));
        setAccuracyDetails({ score: normalizedScore.toFixed(1) });

        if (normalizedScore > 75) {
          setFeedback('✓ EXCELLENT! Great job!');
          setScore(prev => prev + 100);
        } else if (normalizedScore > 50) {
          setFeedback('✓ Good! Keep practicing!');
          setScore(prev => prev + 50);
        } else {
          setFeedback('Try again! Study the reference shape more carefully.');
        }

        setTimeout(() => {
          clearCanvas();
          setFeedback('');
        }, 2000);
      } else {
        setFeedback('Reference not loaded properly. Try loading the word again.');
      }
    } catch (error) {
      console.error('Recognition error:', error);
      setFeedback('Error recognizing drawing');
    }
  };

  // Get list of dictionary words for search
  const dictionaryWords = Object.keys(GREGG_DICTIONARY).slice(0, 100); // Limit to first 100
  const filteredWords = dictionaryWords.filter(word =>
    word.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="screen practice-screen">
      <div className="practice-container">
        <button className="btn-back-main" onClick={onBack}>
          <span className="btn-back-icon">←</span>
          <span className="btn-back-text">RETURN</span>
        </button>

        <h2 className="practice-title">PRACTICE GREGG SHORTHAND</h2>

        <div className="practice-content">
          {/* Left Panel - Input & Drawing */}
          <div className="panel">
            <h2>📝 Practice Area</h2>

            <div className="input-section">
              <label htmlFor="wordInput">Enter a word to practice:</label>
              <input
                type="text"
                id="wordInput"
                placeholder="Type a word (e.g., 'a', 'the', 'hello')"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyPress={(e) => {
                  if (e.key === 'Enter' && searchQuery.trim()) {
                    loadWord(searchQuery.trim().toLowerCase());
                    setSearchQuery('');
                  }
                }}
              />
              <div className="button-group">
                <button onClick={() => {
                  if (searchQuery.trim()) {
                    loadWord(searchQuery.trim().toLowerCase());
                    setSearchQuery('');
                  }
                }}>Load Word</button>
                <button className="secondary" onClick={loadRandomWord}>Random Word</button>
              </div>
            </div>

            <div className="canvas-container">
              <canvas
                id="guideCanvas"
                ref={guideCanvasRef}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  pointerEvents: 'none',
                  zIndex: 1,
                }}
              />
              <canvas
                id="drawCanvas"
                ref={drawCanvasRef}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  background: 'transparent',
                  zIndex: 2,
                  cursor: 'crosshair',
                  touchAction: 'none',
                }}
                onMouseDown={startDrawing}
                onMouseMove={draw}
                onMouseUp={stopDrawing}
                onMouseLeave={stopDrawing}
                onTouchStart={startDrawing}
                onTouchMove={draw}
                onTouchEnd={stopDrawing}
              />
            </div>

            <div className="button-group">
              <button className="success" onClick={checkDrawing}>✓ Check My Drawing</button>
              <button className="secondary" onClick={clearCanvas}>Clear Canvas</button>
            </div>

            {feedback && (
              <div className={`info-box ${feedback.includes('✓') ? 'success' : 'error'}`}>
                {feedback}
              </div>
            )}

            {accuracyDetails && (
              <div className="info-box success">
                <h3>Recognition Details</h3>
                <p><strong>Accuracy Score:</strong> {accuracyDetails.score}%</p>
                <p><strong>DTW Distance:</strong> <span id="dtwScore">{dtwScore}</span></p>
                <p><strong>Algorithm:</strong> Dynamic Time Warping (Direction-Sensitive)</p>
              </div>
            )}
          </div>

          {/* Right Panel - Reference Display */}
          <div className="panel">
            <h2>📖 Reference</h2>
            {currentWord && (
              <div style={{ marginBottom: '15px' }}>
                <p style={{ fontWeight: 'bold', color: '#333' }}>Word: {currentWord}</p>
              </div>
            )}
            <div
              id="referenceDisplay"
              ref={referenceDisplayRef}
              className="shorthand-display"
              style={{ minHeight: '200px', display: currentWord ? 'block' : 'none' }}
            />
            {!currentWord && (
              <div className="no-selection" style={{ textAlign: 'center', padding: '40px' }}>
                <p>👆 Load a word to see the reference shape</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Practice;
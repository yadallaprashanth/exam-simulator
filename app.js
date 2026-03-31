/**
 * GCP Exam Simulator - Core Logic
 */

class ExamSimulator {
    constructor() {
        this.allQuestions = [];
        this.currentQuestions = [];
        this.userAnswers = {};
        this.currentIndex = 0;
        this.timerInterval = null;
        this.secondsElapsed = 0;
        this.mode = '';
        this.revealed = new Set(); // Stores indices of revealed questions

        this.elements = {
            landing: document.getElementById('landing-screen'),
            exam: document.getElementById('exam-screen'),
            results: document.getElementById('results-screen'),
            rangeGrid: document.getElementById('range-buttons'),
            totalQuestions: document.getElementById('total-questions'),
            questionText: document.getElementById('question-text'),
            optionsContainer: document.getElementById('options-container'),
            currentQNum: document.getElementById('current-q-num'),
            totalQNum: document.getElementById('total-q-num'),
            progressFill: document.getElementById('progress-fill'),
            timer: document.getElementById('timer'),
            prevBtn: document.getElementById('prev-btn'),
            nextBtn: document.getElementById('next-btn'),
            submitExamBtn: document.getElementById('submit-exam-btn'),
            finalScore: document.getElementById('final-score'),
            resultMsg: document.getElementById('result-message'),
            scoreDetail: document.getElementById('score-detail'),
            reviewBtn: document.getElementById('review-btn'),
            restartBtn: document.getElementById('restart-btn'),
            reviewSection: document.getElementById('review-section'),
            reviewList: document.getElementById('review-list'),
            customFrom: document.getElementById('custom-from'),
            customTo: document.getElementById('custom-to'),
            startCustomBtn: document.getElementById('start-custom-btn'),
            feedbackContainer: document.getElementById('feedback-container')
        };

        this.init();
    }

    async init() {
        try {
            // Load from local questions.json
            const response = await fetch('questions.json?v=' + Date.now());
            this.allQuestions = await response.json();
            this.elements.totalQuestions.textContent = this.allQuestions.length;
            
            // Setup custom range inputs
            this.elements.customFrom.max = this.allQuestions.length;
            this.elements.customTo.max = this.allQuestions.length;
            this.elements.customTo.value = Math.min(50, this.allQuestions.length);

            this.setupRangeSelectors();
            this.attachEventListeners();
        } catch (error) {
            console.error('Failed to load questions:', error);
            alert('Error loading questions. Check console/network.');
        }
    }

    setupRangeSelectors() {
        const setSize = 50;
        const totalSets = Math.ceil(this.allQuestions.length / setSize);
        this.elements.rangeGrid.innerHTML = '';
        for (let i = 0; i < totalSets; i++) {
            const start = i * setSize + 1;
            const end = Math.min((i + 1) * setSize, this.allQuestions.length);
            const btn = document.createElement('button');
            btn.className = 'range-btn';
            btn.textContent = `${start} - ${end}`;
            btn.onclick = () => this.startExam('set', { start: start - 1, end: end });
            this.elements.rangeGrid.appendChild(btn);
        }
    }

    attachEventListeners() {
        document.querySelector('[data-mode="random"]').onclick = () => this.startExam('random');
        this.elements.nextBtn.onclick = () => this.navigate(1);
        this.elements.prevBtn.onclick = () => this.navigate(-1);
        this.elements.submitExamBtn.onclick = () => this.finishExam();
        this.elements.restartBtn.onclick = () => location.reload();
        
        this.elements.startCustomBtn.onclick = () => {
            const from = parseInt(this.elements.customFrom.value);
            const to = parseInt(this.elements.customTo.value);
            
            if (isNaN(from) || isNaN(to) || from < 1 || to < 1 || from > this.allQuestions.length || to > this.allQuestions.length) {
                alert(`Please enter a valid range between 1 and ${this.allQuestions.length}`);
                return;
            }
            if (from > to) {
                alert("'From' must be less than or equal to 'To'");
                return;
            }
            
            this.startExam('set', { start: from - 1, end: to });
        };

        this.elements.reviewBtn.onclick = () => {
            this.elements.reviewSection.classList.toggle('hidden');
            if (!this.elements.reviewSection.classList.contains('hidden')) {
                this.renderReview();
                this.elements.reviewSection.scrollIntoView({ behavior: 'smooth' });
            }
        };
    }

    startExam(mode, range = null) {
        this.mode = mode;
        this.userAnswers = {};
        this.revealed = new Set();
        this.currentIndex = 0;
        this.secondsElapsed = 0;

        if (mode === 'random') {
            const shuffled = [...this.allQuestions].sort(() => 0.5 - Math.random());
            this.currentQuestions = shuffled.slice(0, 50);
        } else {
            this.currentQuestions = this.allQuestions.slice(range.start, range.end);
        }

        this.currentQuestions = this.currentQuestions.map(q => {
            const originalOptions = q.options.map((opt, idx) => ({
                text: opt,
                isCorrect: q.answer.includes(idx)
            }));
            return {
                ...q,
                shuffledOptions: this.shuffleArray(originalOptions),
                isMulti: q.answer.length > 1
            };
        });

        this.showScreen('exam');
        this.renderQuestion();
        this.startTimer();
    }

    shuffleArray(array) {
        const newArr = [...array];
        for (let i = newArr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [newArr[i], newArr[j]] = [newArr[j], newArr[i]];
        }
        return newArr;
    }

    showScreen(screenId) {
        Object.values(this.elements.landing.parentElement.children).forEach(s => s.classList.remove('active'));
        document.getElementById(`${screenId}-screen`).classList.add('active');
    }

    getSelectedSet(index) {
        if (!this.userAnswers[index]) {
            this.userAnswers[index] = new Set();
        }
        return this.userAnswers[index];
    }

    renderQuestion() {
        const q = this.currentQuestions[this.currentIndex];
        const selected = this.getSelectedSet(this.currentIndex);
        const isRevealed = this.revealed.has(this.currentIndex);
        const isCorrect = this.isQuestionCorrect(q, selected);

        this.elements.currentQNum.textContent = this.currentIndex + 1;
        this.elements.totalQNum.textContent = this.currentQuestions.length;

        const correctCount = q.shuffledOptions.filter(o => o.isCorrect).length;
        const hint = q.isMulti
            ? `<span class="multi-hint">Select ${correctCount} answers</span>`
            : '';
        this.elements.questionText.innerHTML = `${q.question}${hint}`;

        const progress = ((this.currentIndex + 1) / this.currentQuestions.length) * 100;
        this.elements.progressFill.style.width = `${progress}%`;

        this.elements.optionsContainer.innerHTML = '';
        q.shuffledOptions.forEach((opt, idx) => {
            const div = document.createElement('div');
            const isSelected = selected.has(idx);
            let stateClass = '';
            if (isRevealed) {
                if (opt.isCorrect) stateClass = 'revealed-correct';
                else if (isSelected) stateClass = 'revealed-incorrect';
            }
            
            div.className = `option-item ${isSelected ? 'selected' : ''} ${q.isMulti ? 'multi' : 'single'} ${stateClass} ${isRevealed ? 'locked' : ''}`;
            div.innerHTML = `
                <div class="option-box ${q.isMulti ? 'checkbox' : 'radio'}">
                    ${isSelected ? (q.isMulti ? '✓' : '') : ''}
                </div>
                <div class="option-content">${opt.text}</div>
            `;
            if (!isRevealed) div.onclick = () => this.selectOption(idx);
            this.elements.optionsContainer.appendChild(div);
        });

        if (isRevealed) {
            this.elements.feedbackContainer.classList.remove('hidden');
            this.elements.feedbackContainer.className = `feedback-container ${isCorrect ? 'correct' : 'incorrect'}`;
            
            const correctTexts = q.shuffledOptions
                .filter(o => o.isCorrect)
                .map(o => o.text)
                .join(', ');

            this.elements.feedbackContainer.innerHTML = `
                <span class="feedback-title">${isCorrect ? '✨ Correct!' : '❌ Incorrect'}</span>
                <p>Correct answer: <strong>${correctTexts}</strong></p>
            `;
            
            if (this.currentIndex < this.currentQuestions.length - 1) {
                this.elements.nextBtn.textContent = 'Continue';
            }
        } else {
            this.elements.feedbackContainer.classList.add('hidden');
            this.elements.nextBtn.textContent = 'Next';
        }

        this.elements.prevBtn.disabled = this.currentIndex === 0;
        if (this.currentIndex === this.currentQuestions.length - 1) {
            this.elements.nextBtn.classList.add('hidden');
            this.elements.submitExamBtn.classList.remove('hidden');
        } else {
            this.elements.nextBtn.classList.remove('hidden');
            this.elements.submitExamBtn.classList.add('hidden');
        }
    }

    selectOption(index) {
        const q = this.currentQuestions[this.currentIndex];
        const selected = this.getSelectedSet(this.currentIndex);

        if (q.isMulti) {
            if (selected.has(index)) {
                selected.delete(index);
            } else {
                selected.add(index);
            }
        } else {
            selected.clear();
            selected.add(index);
        }

        this.renderQuestion();
    }

    navigate(step) {
        if (step === 1 && !this.revealed.has(this.currentIndex)) {
            const selected = this.userAnswers[this.currentIndex];
            if (!selected || selected.size === 0) {
                alert("Please select an answer first.");
                return;
            }
            this.revealed.add(this.currentIndex);
            this.renderQuestion();
            return;
        }

        this.currentIndex += step;
        this.renderQuestion();
    }

    startTimer() {
        clearInterval(this.timerInterval);
        this.timerInterval = setInterval(() => {
            this.secondsElapsed++;
            const mins = Math.floor(this.secondsElapsed / 60).toString().padStart(2, '0');
            const secs = (this.secondsElapsed % 60).toString().padStart(2, '0');
            this.elements.timer.textContent = `${mins}:${secs}`;
        }, 1000);
    }

    isQuestionCorrect(q, selected) {
        if (!selected || selected.size === 0) return false;
        const correctIndices = new Set(
            q.shuffledOptions
                .map((opt, idx) => opt.isCorrect ? idx : -1)
                .filter(i => i !== -1)
        );
        if (selected.size !== correctIndices.size) return false;
        for (const idx of selected) {
            if (!correctIndices.has(idx)) return false;
        }
        return true;
    }

    finishExam() {
        clearInterval(this.timerInterval);
        let correctCount = 0;

        this.currentQuestions.forEach((q, idx) => {
            const selected = this.userAnswers[idx];
            if (this.isQuestionCorrect(q, selected)) {
                correctCount++;
            }
        });

        const percentage = Math.round((correctCount / this.currentQuestions.length) * 100);
        this.elements.finalScore.textContent = `${percentage}%`;
        this.elements.scoreDetail.textContent = `You got ${correctCount} out of ${this.currentQuestions.length} correct.`;

        const circle = this.elements.finalScore.parentElement;
        if (percentage >= 80) {
            this.elements.resultMsg.textContent = "Excellent! You're ready.";
            circle.style.borderColor = "var(--secondary)";
            this.elements.finalScore.style.color = "var(--secondary)";
        } else if (percentage >= 60) {
            this.elements.resultMsg.textContent = "Good effort! Keep practicing.";
            circle.style.borderColor = "var(--warning)";
            this.elements.finalScore.style.color = "var(--warning)";
        } else {
            this.elements.resultMsg.textContent = "Needs more work. Don't give up!";
            circle.style.borderColor = "var(--danger)";
            this.elements.finalScore.style.color = "var(--danger)";
        }

        this.showScreen('results');
    }

    renderReview() {
        this.elements.reviewList.innerHTML = '';
        this.currentQuestions.forEach((q, idx) => {
            const selected = this.userAnswers[idx] || new Set();
            const isCorrect = this.isQuestionCorrect(q, selected);

            const div = document.createElement('div');
            div.className = `review-item ${isCorrect ? 'correct' : 'incorrect'}`;

            let optionsHtml = '';
            q.shuffledOptions.forEach((opt, oIdx) => {
                const userPicked = selected.has(oIdx);
                let statusClass = '';
                let prefix = '';

                if (opt.isCorrect) {
                    statusClass = 'correct-ans';
                    prefix = '✓ ';
                }
                if (userPicked && !opt.isCorrect) {
                    statusClass = 'user-incorrect';
                    prefix = '✗ ';
                }
                if (userPicked && opt.isCorrect) {
                    prefix = '✓ ';
                }

                optionsHtml += `<div class="review-opt ${statusClass}">${prefix}${opt.text}</div>`;
            });

            const multiLabel = q.isMulti
                ? `<span class="review-multi-badge">Multi-answer</span>`
                : '';

            div.innerHTML = `
                <h5>${multiLabel} Q${idx + 1}: ${q.question}</h5>
                <div class="review-options">${optionsHtml}</div>
                ${!isCorrect ? '<p class="review-hint">Correct answer(s) shown in green.</p>' : ''}
            `;
            this.elements.reviewList.appendChild(div);
        });
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.simulator = new ExamSimulator();
});

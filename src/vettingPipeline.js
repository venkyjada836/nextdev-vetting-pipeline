class VettingPipeline {
  constructor(options = {}) {
    this.candidates = [];
    this.scores = {};
    this.commitments = {};
    this.nextId = 0;
    this.passingScore = options.passingScore || 60;
  }

  registerCandidate(candidate) {
    const { email, name, skills, rate, maxHours } = candidate;

    if (!email || !name) {
      throw new Error("Invalid candidate");
    }

    const existing = this.candidates.find(c => c.email === email);

    if (existing) {
      existing.name = name;
      existing.skills = skills;
      existing.rate = rate;
      existing.maxHours = maxHours;
      return existing.id;
    }

    const id = this.nextId++;

    const newCandidate = {
      id,
      email,
      name,
      skills,
      rate,
      maxHours,
      stage: "linkedin"
    };

    this.candidates.push(newCandidate);

    return id;
  }

  recordScore(candidateId, stage, score) {

    const validStages = ["linkedin", "technical", "interview"];

    if (!validStages.includes(stage)) {
      throw new Error("Invalid stage");
    }

    if (typeof score !== "number" || score < 0 || score > 100) {
      throw new Error("Invalid score");
    }

    const candidate = this.candidates.find(c => c.id === candidateId);

    if (!candidate) {
      throw new Error("Candidate not found");
    }

    if (!this.scores[candidateId]) {
      this.scores[candidateId] = {};
    }

    if (!this.scores[candidateId][stage]) {
      this.scores[candidateId][stage] = [];
    }

    this.scores[candidateId][stage].push(score);

    return { candidateId, stage, score, recorded: true };
  }

  advanceStage(candidateId) {

    const candidate = this.candidates.find(c => c.id === candidateId);

    if (!candidate) {
      throw new Error("Candidate not found");
    }

    const currentStage = candidate.stage;

    const scores = this.scores[candidateId]?.[currentStage];

    if (!scores || scores.length === 0) {
      throw new Error("No scores recorded");
    }

    const avg = scores.reduce((a,b)=>a+b,0) / scores.length;

    if (avg < this.passingScore) {
      throw new Error("Candidate did not pass");
    }

    const stages = ["linkedin","technical","interview","vetted"];

    const nextStage = stages[stages.indexOf(currentStage)+1];

    candidate.stage = nextStage;

    return nextStage;
  }

  calculateVettingScore(candidateId) {

    const candidateScores = this.scores[candidateId];

    if (!candidateScores) return 0;

    const weights = {
      linkedin:0.2,
      technical:0.5,
      interview:0.3
    };

    let totalWeight = 0;
    let weightedScore = 0;

    for (const stage in weights) {

      const scores = candidateScores[stage];

      if (scores && scores.length > 0) {

        const avg = scores.reduce((a,b)=>a+b,0)/scores.length;

        weightedScore += avg * weights[stage];

        totalWeight += weights[stage];
      }
    }

    if (totalWeight === 0) return 0;

    const finalScore = weightedScore / totalWeight;

    return Number(finalScore.toFixed(2));
  }

  matchToRole(candidateId, role) {

    const candidate = this.candidates.find(c => c.id === candidateId);

    if (!candidate) throw new Error("Candidate not found");

    const score = this.calculateVettingScore(candidateId);

    const details = {};

    details.vetted = candidate.stage === "vetted";

    const matchedSkills = role.requiredSkills.filter(skill =>
      candidate.skills.includes(skill)
    );

    const coverage = matchedSkills.length / role.requiredSkills.length;

    details.skillCoverage = coverage >= 0.7;

    if (candidate.rate === "negotiable") {
      details.budget = true;
    } else {
      details.budget = candidate.rate <= role.budget;
    }

    const committed = (this.commitments[candidateId] || [])
      .reduce((sum,c)=>sum+c.hours,0);

    const available = candidate.maxHours - committed;

    details.availability = available >= role.hoursNeeded;

    const matched =
      details.vetted &&
      details.skillCoverage &&
      details.budget &&
      details.availability;

    return { matched, score, details };
  }

  getLeaderboard(stage) {

    const result = [];

    for (const candidate of this.candidates) {

      const scores = this.scores[candidate.id]?.[stage];

      if (!scores || scores.length === 0) continue;

      const avg = scores.reduce((a,b)=>a+b,0)/scores.length;

      if (avg < this.passingScore) continue;

      result.push({
        id:candidate.id,
        name:candidate.name,
        score:Number(avg.toFixed(2))
      });
    }

    return result.sort((a,b)=>b.score-a.score);
  }

  commitMatch(candidateId, projectId, hours) {
    if (!this.commitments[candidateId]) this.commitments[candidateId] = [];
    this.commitments[candidateId].push({ projectId, hours });
  }
}

module.exports = VettingPipeline;
const classifyStudent = (average) => {
  if (average >= 80) return "Good";
  if (average >= 50) return "Average";
  return "Poor";
};

module.exports = classifyStudent;

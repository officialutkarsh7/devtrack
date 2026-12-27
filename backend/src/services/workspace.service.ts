const projects = [
  { name: "Website Redesign", key: "WEB", color: "#6ee7b7" },
  { name: "API Development", key: "API", color: "#93c5fd" },
  { name: "Quality Assurance", key: "QA", color: "#c4b5fd" },
];

const issues = [
  {
    id: "WEB-101",
    title: "Redesign navigation",
    project: "Website Redesign",
    status: "In Progress",
    priority: "High",
    assignee: "Utkarsh",
  },
  {
    id: "API-102",
    title: "Create authentication API",
    project: "API Development",
    status: "To Do",
    priority: "High",
    assignee: "Utkarsh",
  },
  {
    id: "QA-103",
    title: "Test responsive layout",
    project: "Quality Assurance",
    status: "Done",
    priority: "Medium",
    assignee: "Team",
  },
  {
    id: "WEB-104",
    title: "Fix mobile menu",
    project: "Website Redesign",
    status: "Done",
    priority: "Medium",
    assignee: "Team",
  },
  {
    id: "API-105",
    title: "Validate request payload",
    project: "API Development",
    status: "In Review",
    priority: "High",
    assignee: "Utkarsh",
  },
  {
    id: "QA-106",
    title: "Cross-browser testing",
    project: "Quality Assurance",
    status: "To Do",
    priority: "Low",
    assignee: "Team",
  },
];

export const getProjects = () => projects;
export const getIssues = () => issues;
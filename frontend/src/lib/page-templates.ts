/**
 * Predefined page templates for quick setup.
 * Each template provides HTML content compatible with TipTap.
 */

export interface PageTemplate {
  id: string;
  name: string;
  emoji: string;
  description: string;
  content: string;
}

export const PAGE_TEMPLATES: PageTemplate[] = [
  {
    id: "blank",
    name: "Blank page",
    emoji: "📄",
    description: "Start from scratch",
    content: "",
  },
  {
    id: "meeting-notes",
    name: "Meeting Notes",
    emoji: "📝",
    description: "Agenda, attendees, action items",
    content: `<h2>Meeting Notes</h2>
<p><strong>Date:</strong> ${new Date().toLocaleDateString()}</p>
<p><strong>Attendees:</strong></p>
<ul><li><p></p></li></ul>
<h3>Agenda</h3>
<ol><li><p></p></li></ol>
<h3>Discussion</h3>
<p></p>
<h3>Action Items</h3>
<ul data-type="taskList">
<li data-type="taskItem" data-checked="false"><p></p></li>
</ul>`,
  },
  {
    id: "todo-list",
    name: "To-Do List",
    emoji: "✅",
    description: "Simple task checklist",
    content: `<h2>To-Do List</h2>
<ul data-type="taskList">
<li data-type="taskItem" data-checked="false"><p>Task 1</p></li>
<li data-type="taskItem" data-checked="false"><p>Task 2</p></li>
<li data-type="taskItem" data-checked="false"><p>Task 3</p></li>
</ul>`,
  },
  {
    id: "journal",
    name: "Daily Journal",
    emoji: "📓",
    description: "Reflect on your day",
    content: `<h2>📓 Daily Journal — ${new Date().toLocaleDateString()}</h2>
<h3>What happened today?</h3>
<p></p>
<h3>What went well?</h3>
<p></p>
<h3>What could be improved?</h3>
<p></p>
<h3>Tomorrow's priorities</h3>
<ul data-type="taskList">
<li data-type="taskItem" data-checked="false"><p></p></li>
</ul>`,
  },
  {
    id: "project-plan",
    name: "Project Plan",
    emoji: "🚀",
    description: "Goals, milestones, and tasks",
    content: `<h2>🚀 Project Plan</h2>
<h3>Overview</h3>
<p>Describe the project objective and scope.</p>
<h3>Goals</h3>
<ul>
<li><p></p></li>
</ul>
<h3>Milestones</h3>
<table>
<tr><th>Milestone</th><th>Due Date</th><th>Status</th></tr>
<tr><td>Milestone 1</td><td></td><td>Not started</td></tr>
<tr><td>Milestone 2</td><td></td><td>Not started</td></tr>
</table>
<h3>Tasks</h3>
<ul data-type="taskList">
<li data-type="taskItem" data-checked="false"><p></p></li>
</ul>
<h3>Notes</h3>
<p></p>`,
  },
  {
    id: "weekly-review",
    name: "Weekly Review",
    emoji: "📊",
    description: "Review your week and plan ahead",
    content: `<h2>📊 Weekly Review</h2>
<h3>Accomplishments</h3>
<ul><li><p></p></li></ul>
<h3>Challenges</h3>
<ul><li><p></p></li></ul>
<h3>Learnings</h3>
<p></p>
<h3>Next Week's Focus</h3>
<ol><li><p></p></li></ol>`,
  },
  {
    id: "reading-notes",
    name: "Reading Notes",
    emoji: "📚",
    description: "Notes from a book or article",
    content: `<h2>📚 Reading Notes</h2>
<p><strong>Title:</strong> </p>
<p><strong>Author:</strong> </p>
<p><strong>Date:</strong> ${new Date().toLocaleDateString()}</p>
<h3>Summary</h3>
<p></p>
<h3>Key Takeaways</h3>
<ol><li><p></p></li></ol>
<h3>Favorite Quotes</h3>
<blockquote><p></p></blockquote>
<h3>My Thoughts</h3>
<p></p>`,
  },
  {
    id: "brainstorm",
    name: "Brainstorm",
    emoji: "💡",
    description: "Free-form idea generation",
    content: `<h2>💡 Brainstorm</h2>
<p><strong>Topic:</strong> </p>
<h3>Ideas</h3>
<ul>
<li><p></p></li>
</ul>
<h3>Pros & Cons</h3>
<table>
<tr><th>Idea</th><th>Pros</th><th>Cons</th></tr>
<tr><td></td><td></td><td></td></tr>
</table>
<h3>Next Steps</h3>
<ul data-type="taskList">
<li data-type="taskItem" data-checked="false"><p></p></li>
</ul>`,
  },
];

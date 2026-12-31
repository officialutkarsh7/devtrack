import { test } from "node:test";
import assert from "node:assert/strict";
import { filterIssues } from "../src/lib/issue-filters.ts";
const base = { project:"Portal", projectId:"p1", status:"To Do", priority:"Low",
  assignee:null, assigneeId:null, dueDate:null, description:null, canManage:true };
const issues = [
  {...base,id:"WEB-10", title:"Update API", assignee:"Alex", assigneeId:"me", priority:"High", dueDate:"2026-12-28"},
  {...base,id:"WEB-2", title:"Login flow", assignee:"Alex", assigneeId:"other", priority:"Critical", dueDate:"2026-12-31"},
  {...base,id:"WEB-3", title:"Fix search", description:"API response", dueDate:"2027-01-05"},
  {...base,id:"WEB-4", title:"Release notes", status:"Done", assignee:"Alex", dueDate:"2026-12-01"},
  {...base,id:"OPS-1", title:"Support", projectId:"p2", project:"Operations"},
];
const defaults = { search:"", status:"All", priority:"All", projectId:"", assignee:"all", due:"all",
  sort:"default", userId:"me", board:false, today:"2026-12-31" };
const ids = (filters) => filterIssues(issues,{...defaults,...filters}).map(i=>i.id);
test("multi-word search across fields combines with project",()=>assert.deepEqual(ids({search:"  API portal ",projectId:"p1"}),["WEB-10","WEB-3"]));
test("mine uses ID, legacy name does not masquerade as user",()=>assert.deepEqual(ids({assignee:"mine"}),["WEB-10"]));
test("unassigned and assigned include legacy semantics",()=>{
  assert.deepEqual(ids({assignee:"unassigned"}),["WEB-3","OPS-1"]);
  assert.deepEqual(ids({assignee:"assigned"}),["WEB-10","WEB-2","WEB-4"]);
  assert.deepEqual(ids({assignee:"mine",userId:undefined}),[]);
});
test("date scopes across year boundary and completed overdue exclusion",()=>{
  assert.deepEqual(ids({due:"overdue"}),["WEB-10"]);
  assert.deepEqual(ids({due:"today"}),["WEB-2"]);
  assert.deepEqual(ids({due:"week"}),["WEB-2","WEB-3"]);
  assert.deepEqual(ids({due:"none"}),["OPS-1"]);
});
test("sorting does not mutate API data; missing dates last",()=>{
  assert.deepEqual(ids({sort:"priority"}).slice(0,2),["WEB-2","WEB-10"]);
  assert.deepEqual(ids({sort:"due"}),["WEB-4","WEB-10","WEB-2","WEB-3","OPS-1"]);
  assert.deepEqual(ids({sort:"key"}),["OPS-1","WEB-2","WEB-3","WEB-4","WEB-10"]);
  assert.equal(issues[0].id,"WEB-10");
});
test("board ignores status but respects other filters",()=>{
  assert.deepEqual(ids({status:"Done",priority:"High"}),[]);
  assert.deepEqual(ids({status:"Done",priority:"High",board:true}),["WEB-10"]);
});

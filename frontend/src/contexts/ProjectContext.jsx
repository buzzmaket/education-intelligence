import { createContext, useContext, useState, useEffect } from 'react'
import { projectsApi } from '../lib/api'

const ProjectContext = createContext(null)

export function ProjectProvider({ children }) {
  const [projects, setProjects] = useState([])
  const [currentId, setCurrentId] = useState(
    () => localStorage.getItem('currentProjectId') || null
  )
  const [loadingProjects, setLoadingProjects] = useState(true)

  useEffect(() => {
    projectsApi.list().then(r => {
      const list = r.data || []
      setProjects(list)
      // If saved ID no longer exists or nothing saved, default to first project
      const savedId = localStorage.getItem('currentProjectId')
      const valid = list.find(p => p.id === savedId)
      if (!valid && list.length > 0) {
        setCurrentId(list[0].id)
        localStorage.setItem('currentProjectId', list[0].id)
      }
    }).finally(() => setLoadingProjects(false))
  }, [])

  const switchProject = (id) => {
    setCurrentId(id)
    localStorage.setItem('currentProjectId', id)
  }

  const createProject = async (data) => {
    const r = await projectsApi.create(data)
    const created = r.data
    setProjects(prev => [created, ...prev])
    switchProject(created.id)
    return created
  }

  // Called after Dashboard edits the profile so sidebar name stays in sync
  const patchProjectInList = (id, changes) => {
    setProjects(prev => prev.map(p => p.id === id ? { ...p, ...changes } : p))
  }

  const currentProject = projects.find(p => p.id === currentId) || null

  return (
    <ProjectContext.Provider value={{
      projects,
      currentId,
      currentProject,
      loadingProjects,
      switchProject,
      createProject,
      patchProjectInList,
    }}>
      {children}
    </ProjectContext.Provider>
  )
}

export const useProject = () => useContext(ProjectContext)

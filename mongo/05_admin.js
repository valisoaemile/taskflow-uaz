use("uaz_tickets");

// 1. Création d'une vue (View) excluant le champ motDePasse pour le tableau de bord
db.users_publics.drop();
db.createView("users_publics", "users", [
  { $project: { motDePasse: 0 } }
]);

// 2. Création d'un rôle personnalisé (Contrôle d'accès basé sur les rôles - RBAC)
// Autorise uniquement la lecture sur projects, tickets, comments et users_publics (sans accès aux mots de passe hachés)
try { db.dropRole("role_lecture_dashboard"); } catch (e) {}
db.createRole({
  role: "role_lecture_dashboard",
  privileges: [
    { resource: { db: "uaz_tickets", collection: "projects" }, actions: ["find"] },
    { resource: { db: "uaz_tickets", collection: "tickets" }, actions: ["find"] },
    { resource: { db: "uaz_tickets", collection: "comments" }, actions: ["find"] },
    { resource: { db: "uaz_tickets", collection: "users_publics" }, actions: ["find"] }
  ],
  roles: []
});

// 3. Création de l'utilisateur applicatif app_tickets (droits readWrite sur uaz_tickets uniquement)
try { db.dropUser("app_tickets"); } catch (e) {}
print("\n>>> Veuillez saisir le mot de passe pour l'utilisateur 'app_tickets' :");
db.createUser({
  user: "app_tickets",
  pwd: passwordPrompt(),
  roles: [
    { role: "readWrite", db: "uaz_tickets" }
  ]
});

// 4. Création de l'utilisateur analytique tableau_de_bord (lecture seule sans accès aux mots de passe)
try { db.dropUser("tableau_de_bord"); } catch (e) {}
print("\n>>> Veuillez saisir le mot de passe pour l'utilisateur 'tableau_de_bord' :");
db.createUser({
  user: "tableau_de_bord",
  pwd: passwordPrompt(),
  roles: [
    { role: "role_lecture_dashboard", db: "uaz_tickets" }
  ]
});

print("\n=== UTILISATEURS MONGODB CRÉÉS AVEC SUCCÈS ===");
printjson(db.getUsers());
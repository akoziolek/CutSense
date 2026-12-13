describe('Authentication and account', () => {
  it('redirects a guest from a private page to the login modal', () => {
    cy.visitApp('/fabrics')
    cy.location('pathname').should('eq', '/')
    cy.location('search').should('include', 'login=1')
    cy.contains('[role=dialog]', 'Sign in to continue').should('be.visible')
    cy.contains('[role=dialog] button', 'Continue with Google').should('be.visible')
  })

  it('lets a guest browse the landing page', () => {
    cy.visitApp('/')
    cy.contains('Save time and fabric').should('be.visible')
    cy.get('nav').contains('Patterns').should('be.visible')
    cy.get('nav').contains('Fabrics').should('not.exist')
  })

  it('shows the home page of a logged-in user', () => {
    cy.loginAs(1)
    cy.request(`${Cypress.expose('apiUrl')}/users/me`).then(({ body }) => {
      cy.visitApp('/home')
      cy.contains('h1', body.nickname).should('be.visible')
    })
    cy.contains('Quick actions').should('be.visible')
    cy.contains('Statistics').should('be.visible')
  })

  it('signs out and loses access to private pages', () => {
    cy.loginAs(1)
    cy.visitApp('/home')
    cy.get('[aria-label="User menu"]').click()
    cy.contains('[role=menuitem]', 'Sign out').click()
    cy.location('pathname').should('eq', '/')
    cy.getCookie('session').should('not.exist')
    cy.visitApp('/home')
    cy.location('search').should('include', 'login=1')
  })

  it('registers a new Google user with a nickname and then edits it', () => {
    const suffix = Date.now().toString(36)
    const nickname = `e2e_${suffix}`.slice(0, 20)

    cy.task('signRegistration', {
      googleId: `e2e-google-${suffix}`,
      email: `e2e-${suffix}@example.com`,
      name: 'E2E',
    }).then((token) => cy.setCookie('registration_token', token as string))

    cy.visitApp('/?registration=1')
    cy.contains('[role=dialog]', 'Welcome, E2E!').should('be.visible')
    cy.get('[role=dialog]').should('have.length', 1)

    cy.get('[role=dialog] input[placeholder="e.g. alex_k"]')
      .first()
      .type('a!', { force: true })
    cy.contains('Nickname must have 3–20 characters').should('be.visible')
    cy.get('[role=dialog] [data-modal-confirm]').first().should('be.disabled')

    cy.get('[role=dialog] input[placeholder="e.g. alex_k"]').first().clear({ force: true })
    cy.get('[role=dialog] input[placeholder="e.g. alex_k"]')
      .first()
      .type(nickname, { force: true })
    cy.get('[role=dialog] [data-modal-confirm]')
      .first()
      .should('not.be.disabled')
      .click({ force: true })

    cy.get('[aria-label="User menu"]').should('be.visible')
    cy.getCookie('registration_token').should('not.exist')
    cy.getCookie('session').should('exist')

    // edit nickname
    const edited = `${nickname}_2`.slice(0, 20)
    cy.visitApp('/account/edit')
    cy.get('main input').clear()
    cy.get('main input').type(edited)
    cy.contains('button', 'Save').should('not.be.disabled').click()
    cy.location('pathname').should('eq', '/account')
    cy.contains(edited).should('be.visible')
  })

  it('rejects a taken nickname', () => {
    cy.loginAs(1)
    cy.visitApp('/account/edit')
    cy.get('main input').clear()
    cy.get('main input').type('user_2')
    cy.contains('This nickname is already taken').should('be.visible')
    cy.contains('button', 'Save').should('be.disabled')
  })
})

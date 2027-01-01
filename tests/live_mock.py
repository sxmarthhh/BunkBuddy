"""Mock Google OAuth and Supabase at the network boundary. No real credentials."""
import os
from urllib.parse import parse_qs, urlparse
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
    page = browser.new_page()
    page.set_default_timeout(6000)
    errors = []
    page.on('pageerror', lambda e: errors.append(e))
    origin = 'http://127.0.0.1:8193'
    user = dict(id='user-one', email='first@gmail.com')
    state = dict(allowed=True, me=None, people=[], saved=[], links={}, events=[], chats={},
                 blocked=[], admin=False, reports=[], suspendedProfiles=[])
    actions = []
    apt = dict(state)
    deployed = False

    def backend(route):
        req = route.request
        if req.method == 'OPTIONS':
            body = {}
        elif '/auth/v1/authorize' in req.url:
            options = parse_qs(urlparse(req.url).query)
            assert options['provider'] == ['google']
            assert options['redirect_to'] == [origin]
            callback = origin + '/#access_token=fake&refresh_token=fake&expires_in=3600&token_type=bearer'
            route.fulfill(status=302, headers={'Location': callback})
            return
        elif '/auth/v1/user' in req.url:
            body = user
        elif '/rest/v1/rpc/buddy_v4' in req.url:
            route.fulfill(status=404,json={'code':'PGRST202','message':'upgrade pending'},headers={'Access-Control-Allow-Origin':'*'})
            return
        elif '/rest/v1/rpc/buddy_v3' in req.url:
            if deployed and req.post_data_json['portal']=='apartment':
                data = req.post_data_json
                if data['action']=='profile':
                    assert 'block' not in data['payload']
                    assert data['payload']['flat']['budget']=='13500'
                    apt['me'] = dict(data['payload'], id=user['id'])
                body = dict(apt, seed=state['me']) if data['action']=='read' else True
            else:
                route.fulfill(status=404,json={'code':'PGRST202','message':'migration pending'},headers={'Access-Control-Allow-Origin':'*'})
                return
        elif '/rest/v1/rpc/buddy_v2' in req.url:
            data = req.post_data_json
            actions.append(data['action'])
            if data['action'] == 'profile':
                state['me'] = dict(data['payload'], id=user['id'])
            elif data['action'] == 'suspend':
                assert data['payload'] == 'other@gmail.com'
                state['suspendedProfiles'] = ['abcd1234']
            elif data['action'] == 'restore':
                assert data['target'] == 'abcd1234'
                state['suspendedProfiles'] = []
            body = state if data['action'] == 'read' else True
        else:
            body = {}
        route.fulfill(json=body, headers={'Access-Control-Allow-Origin': '*',
                      'Access-Control-Allow-Headers': '*','Access-Control-Allow-Methods': 'GET, POST, OPTIONS'})

    def click(label):
        page.get_by_role('button', name=label, exact=True).click()

    page.route('https://bb-test.supabase.co/**', backend)
    page.route_web_socket('wss://bb-test.supabase.co/**', lambda ws: None)
    page.goto(origin)
    click('Hostel · On Campus')
    page.get_by_text('Anyone with a Gmail account can join.', exact=False).wait_for()
    click('Continue with Google')
    page.get_by_label('Full name').fill('First Student')
    click('Create profile')
    page.get_by_text('No new matches yet').wait_for()
    assert state['me']['name'] == 'First Student'
    assert page.locator('article').count() == 0
    assert 'approve' not in actions
    click('Account menu')
    assert page.get_by_text('Admin dashboard').count() == 0
    state.update(allowed=False, suspended=True)
    page.reload()
    page.get_by_text('This account has been suspended.', exact=False).wait_for()
    state.update(allowed=True, suspended=False, admin=True)
    click('Check access')
    click('Account menu')
    click('Admin dashboard')
    page.get_by_label('Sign-in email').fill('other@gmail.com')
    click('Suspend account')
    click('Suspend')
    page.get_by_text('Account suspended', exact=True).wait_for()
    click('Account menu')
    click('Admin dashboard')
    page.get_by_text('Suspended profiles · 1').wait_for()
    page.get_by_role('button', name='Restore access').last.click()
    page.get_by_text('Suspended profiles · 0').wait_for()
    click('Close')
    click('Switch portal · Hostel')
    click('Apartment · Off Campus')
    page.get_by_text('Apartment setup is still in progress.',exact=False).wait_for()
    assert not page.get_by_text('Delete account',exact=True).count()
    deployed=True
    click('Check access')
    page.get_by_text('Create your apartment profile').wait_for()
    assert page.get_by_label('Full name').input_value()=='First Student'
    click('Let’s find one')
    page.get_by_label('Preferred locality').select_option('Tiger Circle')
    page.get_by_label('Move-in date').fill('2027-08-01')
    page.get_by_label('Max budget').fill('13500')
    click('Create profile')
    page.get_by_text('No new matches yet').wait_for()
    assert apt['me']['flat']['area']=='Tiger Circle'
    assert 'flat' not in state['me']
    click('Account menu')
    click('Sign out')
    page.get_by_text('Where are you planning to',exact=False).wait_for()
    page.get_by_role('button', name='Explore demo').first.click()
    click('Hostel · On Campus')
    page.get_by_text('Panda #4827').first.wait_for()
    assert not errors, errors
    print('Mock Google OAuth, signup, suspension, restore, sign-out and demo isolation passed.')
    browser.close()

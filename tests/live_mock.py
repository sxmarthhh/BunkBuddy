"""Mock the network boundary for the production login flow. No Supabase credentials."""
import json
import os
from playwright.sync_api import sync_playwright
from datetime import datetime
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
    page = browser.new_page()
    page.set_default_timeout(4000)
    errors=[]
    page.on('pageerror', lambda e:errors.append(e))
    state = dict(allowed=True, me=None,people=[],saved=[],links={},events=[],chats={},blocked=[],admin=False,reports=[])
    def backend(route):
        req=route.request
        if req.method=='OPTIONS':
            body={}
        elif '/auth/v1/token' in req.url:
            body=dict(user=dict(id='user-one',email='a@example.org'),access_token='fake', refresh_token='fake',expires_in=3600,token_type='bearer')
        elif '/rest/v1/rpc/buddy_v2' in req.url:
            data=req.post_data_json
            if data['action']=='profile':
                state['me']=dict(data['payload'],id='user-one')
            body=state if data['action']=='read' else True
        else:
            body={}
        route.fulfill(json=body,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS'})
    page.route('https://bb-test.supabase.co/**',backend)
    page.route_web_socket('wss://bb-test.supabase.co/**',lambda ws:None)
    page.goto('http://127.0.0.1:8193')
    page.get_by_label('Email',exact=True).fill('a@example.org')
    page.get_by_label('Password',exact=True).fill('MockPassword')
    page.get_by_role('button',name='Sign in',exact=True).click()
    page.get_by_label('Full name').fill('First Student')
    page.get_by_role('button',name='Create profile').click()
    page.get_by_text('No new matches yet').wait_for()
    assert state['me']['name']=='First Student'
    assert page.locator('article').count()==0
    page.get_by_role('button',name='Account menu').click()
    page.get_by_role('button',name='Sign out').click()
    page.get_by_text('Student access').wait_for()
    page.get_by_role('button',name='Explore demo').first.click()
    page.get_by_text('Panda #4827').wait_for()
    assert not errors,errors
    print('Mocked live sign-in, onboarding, no-seed discovery, sign-out, and demo isolation passed.')
    browser.close()

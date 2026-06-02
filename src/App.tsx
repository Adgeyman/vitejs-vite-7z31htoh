import React, { useState, useEffect } from 'react';
import { supabase } from './supabaseClient';

// Types
interface FamilyMember {
  id: string;
  name: string;
  avatar_emoji: string;
  color: string;
}

interface ScheduleEvent {
  id: string;
  title: string;
  family_member_id: string;
  time: string;
  day_of_week: number;
  duration_minutes: number;
}

interface Chore {
  id: string;
  title: string;
  family_member_id: string;
  points: number;
  last_completed: string | null;
}

interface ShoppingItem {
  id: string;
  name: string;
  quantity: number;
  is_checked: boolean;
}

export default function App() {
  // Auth State
  const [session, setSession] = useState<any>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSigningUp, setIsSigningUp] = useState(false);
  const [authError, setAuthError] = useState('');
  const [loading, setLoading] = useState(false);

  // App Data State
  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>([]);
  const [scheduleEvents, setScheduleEvents] = useState<ScheduleEvent[]>([]);
  const [chores, setChores] = useState<Chore[]>([]);
  const [shoppingItems, setShoppingItems] = useState<ShoppingItem[]>([]);
  const [newShoppingItem, setNewShoppingItem] = useState('');
  
  // Premium State
  const [isPremium, setIsPremium] = useState(false);
  const [trialDaysLeft, setTrialDaysLeft] = useState(30);
  const [showSubscriptionModal, setShowSubscriptionModal] = useState(false);
  
  // UI State
  const [currentTab, setCurrentTab] = useState<'schedule' | 'chores' | 'shopping' | 'settings'>('shopping');
  const [showAddMember, setShowAddMember] = useState(false);
  const [newMemberName, setNewMemberName] = useState('');
  const [showAddChoreFor, setShowAddChoreFor] = useState<string | null>(null);
  const [newChoreTitle, setNewChoreTitle] = useState('');

  // Load data when user logs in
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session) {
        loadUserData(session.user.id);
        checkSubscriptionStatus(session.user.id);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session) {
        loadUserData(session.user.id);
        checkSubscriptionStatus(session.user.id);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const loadUserData = async (userId: string) => {
    await Promise.all([
      loadFamilyMembers(userId),
      loadScheduleEvents(userId),
      loadChores(userId),
      loadShoppingList(userId)
    ]);
  };

  const loadFamilyMembers = async (userId: string) => {
    const { data } = await supabase
      .from('family_members')
      .select('*')
      .eq('user_id', userId);
    if (data) setFamilyMembers(data);
  };

  const loadScheduleEvents = async (userId: string) => {
    const { data } = await supabase
      .from('schedule_events')
      .select('*')
      .eq('user_id', userId);
    if (data) setScheduleEvents(data);
  };

  const loadChores = async (userId: string) => {
    const { data } = await supabase
      .from('chores')
      .select('*')
      .eq('user_id', userId);
    if (data) setChores(data);
  };

  const loadShoppingList = async (userId: string) => {
    const { data: list } = await supabase
      .from('shopping_lists')
      .select('id')
      .eq('user_id', userId)
      .single();
    
    if (list) {
      const { data: items } = await supabase
        .from('shopping_items')
        .select('*')
        .eq('list_id', list.id);
      if (items) setShoppingItems(items);
    }
  };

  const checkSubscriptionStatus = async (userId: string) => {
    const { data: profile } = await supabase
      .from('profiles')
      .select('is_premium, trial_start_date')
      .eq('id', userId)
      .single();
    
    if (profile) {
      setIsPremium(profile.is_premium);
      if (!profile.is_premium && profile.trial_start_date) {
        const daysLeft = 30 - Math.floor((Date.now() - new Date(profile.trial_start_date).getTime()) / (1000 * 60 * 60 * 24));
        setTrialDaysLeft(Math.max(0, daysLeft));
      }
    }
  };

  const addFamilyMember = async () => {
    if (!newMemberName.trim() || !session) return;
    
    const { error } = await supabase
      .from('family_members')
      .insert([{
        user_id: session.user.id,
        name: newMemberName,
        avatar_emoji: '👤',
        color: '#4F46E5'
      }]);
    
    if (!error) {
      await loadFamilyMembers(session.user.id);
      setNewMemberName('');
      setShowAddMember(false);
    }
  };

  const addChore = async () => {
    if (!newChoreTitle.trim() || !showAddChoreFor || !session) return;
    
    const { error } = await supabase
      .from('chores')
      .insert([{
        user_id: session.user.id,
        family_member_id: showAddChoreFor,
        title: newChoreTitle,
        points: 10,
        frequency: 'daily'
      }]);
    
    if (!error) {
      await loadChores(session.user.id);
      setNewChoreTitle('');
      setShowAddChoreFor(null);
    }
  };

  const completeChore = async (choreId: string) => {
    const { error } = await supabase
      .from('chores')
      .update({ last_completed: new Date().toISOString().split('T')[0] })
      .eq('id', choreId);
    
    if (!error) await loadChores(session.user.id);
  };

  const addShoppingItem = async () => {
    if (!newShoppingItem.trim() || !session) return;
    
    const { data: list } = await supabase
      .from('shopping_lists')
      .select('id')
      .eq('user_id', session.user.id)
      .single();
    
    if (list) {
      const { error } = await supabase
        .from('shopping_items')
        .insert([{
          list_id: list.id,
          name: newShoppingItem,
          quantity: 1,
          is_checked: false
        }]);
      
      if (!error) {
        await loadShoppingList(session.user.id);
        setNewShoppingItem('');
      }
    }
  };

  const toggleShoppingItem = async (itemId: string, currentChecked: boolean) => {
    const { error } = await supabase
      .from('shopping_items')
      .update({ is_checked: !currentChecked })
      .eq('id', itemId);
    
    if (!error) await loadShoppingList(session.user.id);
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setAuthError('');
    
    if (isSigningUp) {
      const { data, error } = await supabase.auth.signUp({ 
        email, 
        password,
        options: {
          data: { trial_start: new Date().toISOString() }
        }
      });
      
      if (error) {
        setAuthError(error.message);
      } else if (data.user) {
        await supabase.from('profiles').insert([{
          id: data.user.id,
          email: email,
          is_premium: false,
          trial_start_date: new Date().toISOString()
        }]);
        
        await supabase.from('shopping_lists').insert([{
          user_id: data.user.id,
          name: 'Main List'
        }]);
        
        alert("🎉 Account created! Please check your email for verification.");
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setAuthError(error.message);
    }
    setLoading(false);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
  };

  // Auth Screen
  if (!session) {
    return (
      <div style={styles.deviceFrame}>
        <div style={styles.authContainer}>
          <span style={{ fontSize: '54px' }}>🏠</span>
          <h1 style={styles.authTitle}>Kinship Hub</h1>
          <p style={styles.authSubtitle}>
            A calm, visual space for ND families to coordinate routines, chores, and shopping together.
          </p>
          <form onSubmit={handleAuth} style={styles.authForm}>
            {authError && <div style={styles.errorBox}>⚠️ {authError}</div>}
            <input type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} style={styles.textInput} required />
            <input type="password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} style={styles.textInput} required />
            <button type="submit" disabled={loading} style={styles.submitBtn}>
              {loading ? '...' : isSigningUp ? 'Start Free Trial' : 'Sign In'}
            </button>
          </form>
          <button onClick={() => setIsSigningUp(!isSigningUp)} style={styles.toggleAuthBtn}>
            {isSigningUp ? 'Already have an account? Sign In' : 'New family? Start 30-day free trial'}
          </button>
        </div>
      </div>
    );
  }

  // Main App
  return (
    <div style={styles.deviceFrame}>
      {!isPremium && trialDaysLeft > 0 && (
        <div style={styles.trialBanner}>
          <span>✨ Free trial: {trialDaysLeft} days left</span>
          <button onClick={() => setShowSubscriptionModal(true)} style={styles.bannerUpgradeBtn}>Upgrade</button>
        </div>
      )}

      <header style={styles.appHeader}>
        <h1 style={styles.appTitle}>🏠 Kinship Hub</h1>
        <span style={styles.userEmailBadge}>{session.user.email?.split('@')[0]}</span>
      </header>

      <nav style={styles.tabNav}>
        <button onClick={() => setCurrentTab('schedule')} style={{
          ...styles.tabLink,
          backgroundColor: currentTab === 'schedule' ? '#EEF2FF' : '#FFFFFF'
        }}>📅 Schedule</button>
        <button onClick={() => setCurrentTab('chores')} style={{
          ...styles.tabLink,
          backgroundColor: currentTab === 'chores' ? '#EEF2FF' : '#FFFFFF'
        }}>⭐ Chores</button>
        <button onClick={() => setCurrentTab('shopping')} style={{
          ...styles.tabLink,
          backgroundColor: currentTab === 'shopping' ? '#EEF2FF' : '#FFFFFF'
        }}>🛒 Shopping</button>
        <button onClick={() => setCurrentTab('settings')} style={{
          ...styles.tabLink,
          backgroundColor: currentTab === 'settings' ? '#EEF2FF' : '#FFFFFF'
        }}>⚙️ Settings</button>
      </nav>

      <main style={styles.viewPort}>
        {currentTab === 'schedule' && (
          <div>
            <div style={styles.flexBetween}>
              <h3>Daily Schedule</h3>
              <button style={styles.smallBtn}>+ Add Event</button>
            </div>
            {scheduleEvents.length === 0 && (
              <div style={styles.emptyState}>
                Add routines for each family member
              </div>
            )}
          </div>
        )}

        {currentTab === 'chores' && (
          <div>
            <div style={styles.flexBetween}>
              <h3>Family Chores</h3>
            </div>
            {familyMembers.map(member => (
              <div key={member.id} style={styles.memberSection}>
                <h4>{member.avatar_emoji} {member.name}'s Tasks</h4>
                {chores.filter(c => c.family_member_id === member.id).map(chore => (
                  <div key={chore.id} style={styles.choreItem}>
                    <span>{chore.title}</span>
                    <button onClick={() => completeChore(chore.id)} style={styles.checkBtn}>
                      {chore.last_completed === new Date().toISOString().split('T')[0] ? '✅' : '⬜'}
                    </button>
                  </div>
                ))}
                {showAddChoreFor === member.id ? (
                  <div style={{ marginTop: '12px' }}>
                    <input 
                      type="text" 
                      placeholder="Chore name" 
                      value={newChoreTitle}
                      onChange={e => setNewChoreTitle(e.target.value)}
                      style={styles.textInput}
                    />
                    <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                      <button onClick={addChore} style={styles.smallBtn}>Save</button>
                      <button onClick={() => setShowAddChoreFor(null)} style={styles.cancelSmallBtn}>Cancel</button>
                    </div>
                  </div>
                ) : (
                  <button onClick={() => setShowAddChoreFor(member.id)} style={styles.smallAddBtn}>
                    + Add chore for {member.name}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {currentTab === 'shopping' && (
          <div>
            <h3>Shopping List</h3>
            <div style={styles.addItemRow}>
              <input 
                type="text" 
                placeholder="Add item..." 
                value={newShoppingItem}
                onChange={e => setNewShoppingItem(e.target.value)}
                onKeyPress={e => e.key === 'Enter' && addShoppingItem()}
                style={styles.textInput}
              />
              <button onClick={addShoppingItem} style={styles.smallBtn}>Add</button>
            </div>
            {shoppingItems.map(item => (
              <div key={item.id} style={styles.shoppingItem}>
                <input 
                  type="checkbox" 
                  checked={item.is_checked}
                  onChange={() => toggleShoppingItem(item.id, item.is_checked)}
                />
                <span style={{ textDecoration: item.is_checked ? 'line-through' : 'none' }}>
                  {item.name} {item.quantity > 1 && `(x${item.quantity})`}
                </span>
              </div>
            ))}
          </div>
        )}

        {currentTab === 'settings' && (
          <div>
            <div style={styles.settingsCard}>
              <h3>👨‍👩‍👧‍👦 Family Members</h3>
              {familyMembers.map(member => (
                <div key={member.id} style={styles.memberItem}>
                  <span>{member.avatar_emoji} {member.name}</span>
                </div>
              ))}
              {showAddMember ? (
                <div style={{ marginTop: '12px' }}>
                  <input 
                    type="text" 
                    placeholder="Name" 
                    value={newMemberName}
                    onChange={e => setNewMemberName(e.target.value)}
                    style={styles.textInput}
                  />
                  <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                    <button onClick={addFamilyMember} style={styles.smallBtn}>Save</button>
                    <button onClick={() => setShowAddMember(false)} style={styles.cancelSmallBtn}>Cancel</button>
                  </div>
                </div>
              ) : (
                <button onClick={() => setShowAddMember(true)} style={styles.smallBtn}>+ Add Family Member</button>
              )}
            </div>
            
            <button onClick={handleLogout} style={styles.logoutBtn}>
              Log Out
            </button>
          </div>
        )}
      </main>

      {/* Upgrade Modal */}
      {showSubscriptionModal && (
        <div style={styles.modalBackdrop}>
          <div style={styles.modalContent}>
            <h3>✨ Unlock Premium Features</h3>
            <p>• Unlimited family members<br/>• Export schedules & charts<br/>• Priority support</p>
            <button onClick={() => {
              setIsPremium(true);
              setShowSubscriptionModal(false);
              alert('Premium activated! (Demo)');
            }} style={styles.premiumBtn}>
              Upgrade - £2.99/month
            </button>
            <button onClick={() => setShowSubscriptionModal(false)} style={styles.cancelBtn}>
              Maybe later
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Styles
const styles = {
  deviceFrame: { 
    fontFamily: 'system-ui, sans-serif', 
    maxWidth: '440px', 
    margin: '0 auto', 
    backgroundColor: '#F8FAFC', 
    minHeight: '100vh', 
    display: 'flex', 
    flexDirection: 'column' as const, 
    color: '#1E293B', 
    position: 'relative' as const 
  },
  authContainer: { 
    display: 'flex', 
    flexDirection: 'column' as const, 
    alignItems: 'center', 
    justifyContent: 'center', 
    flex: 1, 
    padding: '32px', 
    textAlign: 'center' as const, 
    backgroundColor: '#FFFFFF' 
  },
  authTitle: { 
    fontSize: '32px', 
    fontWeight: '900' as const, 
    margin: '12px 0 6px 0', 
    color: '#0F172A' 
  },
  authSubtitle: { 
    fontSize: '15px', 
    color: '#475569', 
    lineHeight: 1.5, 
    marginBottom: '32px' 
  },
  authForm: { 
    width: '100%', 
    display: 'flex', 
    flexDirection: 'column' as const, 
    gap: '14px', 
    textAlign: 'left' as const 
  },
  textInput: { 
    padding: '14px', 
    borderRadius: '14px', 
    border: '2px solid #CBD5E1', 
    fontSize: '16px', 
    backgroundColor: '#F8FAFC' 
  },
  submitBtn: { 
    padding: '16px', 
    borderRadius: '14px', 
    border: 'none', 
    backgroundColor: '#4F46E5', 
    color: '#FFFFFF', 
    fontWeight: '800' as const, 
    fontSize: '16px', 
    cursor: 'pointer', 
    marginTop: '10px' 
  },
  toggleAuthBtn: { 
    border: 'none', 
    backgroundColor: 'transparent', 
    color: '#4F46E5', 
    fontWeight: 'bold', 
    fontSize: '14px', 
    cursor: 'pointer', 
    marginTop: '24px' 
  },
  errorBox: { 
    backgroundColor: '#FEE2E2', 
    color: '#991B1B', 
    padding: '12px', 
    borderRadius: '12px', 
    fontSize: '14px', 
    fontWeight: 'bold' 
  },
  trialBanner: { 
    display: 'flex', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    padding: '10px 16px', 
    backgroundColor: '#EFF6FF', 
    borderBottom: '1px solid #E2E8F0' 
  },
  bannerUpgradeBtn: { 
    backgroundColor: '#4F46E5', 
    color: '#FFFFFF', 
    border: 'none', 
    padding: '6px 12px', 
    borderRadius: '8px', 
    fontSize: '12px', 
    fontWeight: 'bold', 
    cursor: 'pointer' 
  },
  appHeader: { 
    backgroundColor: '#FFFFFF', 
    borderBottom: '2px solid #E2E8F0', 
    padding: '16px', 
    display: 'flex', 
    justifyContent: 'space-between', 
    alignItems: 'center' 
  },
  appTitle: { 
    fontSize: '20px', 
    fontWeight: '900' as const, 
    margin: 0 
  },
  userEmailBadge: { 
    fontSize: '12px', 
    color: '#64748B', 
    backgroundColor: '#F1F5F9', 
    padding: '4px 8px', 
    borderRadius: '6px' 
  },
  tabNav: { 
    display: 'flex', 
    borderBottom: '2px solid #E2E8F0', 
    backgroundColor: '#FFFFFF' 
  },
  tabLink: { 
    flex: 1, 
    padding: '16px 0', 
    border: 'none', 
    fontSize: '14px', 
    fontWeight: '800' as const, 
    cursor: 'pointer' 
  },
  viewPort: { 
    padding: '16px', 
    display: 'flex', 
    flexDirection: 'column' as const, 
    gap: '12px' 
  },
  flexBetween: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '16px'
  },
  memberSection: {
    marginBottom: '24px',
    backgroundColor: '#F9FAFB',
    padding: '12px',
    borderRadius: '12px'
  },
  choreItem: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '8px',
    borderBottom: '1px solid #E5E7EB'
  },
  checkBtn: {
    background: 'none',
    border: 'none',
    fontSize: '20px',
    cursor: 'pointer',
    padding: '4px 8px'
  },
  shoppingItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '8px',
    borderBottom: '1px solid #E5E7EB'
  },
  addItemRow: {
    display: 'flex',
    gap: '8px',
    marginBottom: '16px'
  },
  settingsCard: {
    backgroundColor: '#FFFFFF',
    padding: '16px',
    borderRadius: '12px',
    marginBottom: '16px'
  },
  memberItem: {
    padding: '8px',
    borderBottom: '1px solid #E5E7EB'
  },
  smallBtn: {
    padding: '8px 16px',
    backgroundColor: '#4F46E5',
    color: '#FFFFFF',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
    fontSize: '14px'
  },
  smallAddBtn: {
    padding: '6px 12px',
    backgroundColor: '#10B981',
    color: '#FFFFFF',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
    fontSize: '12px',
    marginTop: '8px'
  },
  cancelSmallBtn: {
    padding: '8px 16px',
    backgroundColor: '#9CA3AF',
    color: '#FFFFFF',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
    fontSize: '14px'
  },
  logoutBtn: {
    width: '100%',
    padding: '12px',
    backgroundColor: '#EF4444',
    color: '#FFFFFF',
    border: 'none',
    borderRadius: '12px',
    cursor: 'pointer',
    marginTop: '16px'
  },
  premiumBtn: {
    width: '100%',
    padding: '16px',
    backgroundColor: '#10B981',
    color: '#FFFFFF',
    border: 'none',
    borderRadius: '12px',
    cursor: 'pointer',
    fontWeight: 'bold'
  },
  cancelBtn: {
    width: '100%',
    padding: '12px',
    backgroundColor: '#F3F4F6',
    border: 'none',
    borderRadius: '12px',
    cursor: 'pointer'
  },
  emptyState: {
    textAlign: 'center',
    padding: '40px',
    color: '#6B7280',
    backgroundColor: '#F9FAFB',
    borderRadius: '12px'
  },
  modalBackdrop: { 
    position: 'absolute' as const, 
    top: 0, 
    left: 0, 
    right: 0, 
    bottom: 0, 
    backgroundColor: 'rgba(0,0,0,0.5)', 
    display: 'flex', 
    alignItems: 'flex-end' as const, 
    zIndex: 1000 
  },
  modalContent: { 
    backgroundColor: '#FFFFFF', 
    width: '100%', 
    padding: '24px', 
    borderTopLeftRadius: '24px', 
    borderTopRightRadius: '24px', 
    display: 'flex', 
    flexDirection: 'column' as const, 
    gap: '12px' 
  }
};